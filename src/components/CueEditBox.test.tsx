import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {parseAssDocument} from '@/lib/document';

import CueEditBox from '@/components/CueEditBox';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 1,0:00:01.00,0:00:04.00,Default,나레이터,0010,0020,0030,,첫 줄
`);

const CUE = DOC.cues[0];

describe('CueEditBox', () => {
  it('asks for a selection when there is none', () => {
    render(<CueEditBox cue={null} />);
    expect(screen.getByTestId('cue-edit-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('cue-text-editor')).not.toBeInTheDocument();
  });

  it('shows every field of the active cue', () => {
    render(<CueEditBox cue={CUE} styles={DOC.styles} />);
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
    expect(screen.getByTestId('cue-end')).toHaveValue('0:00:04.00');
    expect(screen.getByTestId('cue-duration')).toHaveValue('0:00:03.00');
    expect(screen.getByTestId('cue-layer')).toHaveValue(1);
    expect(screen.getByTestId('cue-actor')).toHaveValue('나레이터');
    expect(screen.getByTestId('cue-marginL')).toHaveValue(10);
    expect(screen.getByTestId('cue-text-editor')).toHaveValue('첫 줄');
  });

  it('commits a time only once the field is left', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-start'));
    await userEvent.type(screen.getByTestId('cue-start'), '0:00:02.50');
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith({start: 2.5, end: 4});
  });

  it('reverts a time it cannot read', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-start'));
    await userEvent.type(screen.getByTestId('cue-start'), '아무말');
    await userEvent.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
  });

  it('moves the end when the duration changes, never the start', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-duration'));
    await userEvent.type(screen.getByTestId('cue-duration'), '0:00:05.00');
    await userEvent.tab();

    expect(onChange).toHaveBeenCalledWith({end: 6});
  });

  it('turns the cue into a comment', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.click(screen.getByTestId('cue-comment'));
    expect(onChange).toHaveBeenCalledWith({kind: 'comment'});
  });

  it('keeps an unchanged effect name from replacing the parsed effect', async () => {
    const onChange = vi.fn();
    const banner = {
      ...CUE,
      effect: {name: 'banner', delay: 5, leftToRight: 0, fadeAwayWidth: 0},
    };
    render(<CueEditBox cue={banner} styles={DOC.styles} onChange={onChange} />);

    await userEvent.click(screen.getByTestId('cue-effect'));
    await userEvent.tab();
    // 이름을 그대로 두고 떠났으니 delay 같은 파라미터가 살아남는다.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears the effect when the field is emptied', async () => {
    const onChange = vi.fn();
    const withEffect = {...CUE, effect: {name: 'karaoke'}};
    render(<CueEditBox cue={withEffect} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-effect'));
    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith({effect: undefined});
  });

  it('wraps the selected text in a toggle tag', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.setSelectionRange(0, 2);
    await userEvent.click(screen.getByTestId('cue-tag-b'));

    expect(onChange).toHaveBeenCalledWith({text: '{\\b1}첫 {\\b0}줄'});
  });

  it('inserts a toggle tag at the cursor with nothing selected', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.setSelectionRange(0, 0);
    await userEvent.click(screen.getByTestId('cue-tag-i'));

    expect(onChange).toHaveBeenCalledWith({text: '{\\i1}첫 줄'});
  });

  it('inserts a colour tag in ASS byte order', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.setSelectionRange(0, 0);
    // 빨강은 ASS 에서 &H0000FF& 다 — 바이트가 BGR 순서다.
    fireEvent.change(screen.getByTestId('cue-tag-color-1'), {
      target: {value: '#ff0000'},
    });

    expect(onChange).toHaveBeenLastCalledWith({text: '{\\c&H0000FF&}첫 줄'});
  });

  it('numbers the outline colour tag', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    (screen.getByTestId('cue-text-editor') as HTMLTextAreaElement).setSelectionRange(
      0,
      0
    );
    fireEvent.change(screen.getByTestId('cue-tag-color-3'), {
      target: {value: '#00ff00'},
    });

    expect(onChange).toHaveBeenLastCalledWith({text: '{\\3c&H00FF00&}첫 줄'});
  });

  it('inserts a font size tag on enter', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.setSelectionRange(0, 0);
    await userEvent.type(screen.getByTestId('cue-tag-size'), '72{Enter}');

    expect(onChange).toHaveBeenLastCalledWith({text: '{\\fs72}첫 줄'});
  });

  it('inserts a hard break on shift plus enter', async () => {
    const onChange = vi.fn();
    render(<CueEditBox cue={CUE} styles={DOC.styles} onChange={onChange} />);

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(2, 2);
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');

    expect(onChange).toHaveBeenCalledWith({text: '첫 \\N줄'});
  });

  it('moves on rather than typing a newline on plain enter', async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <CueEditBox
        cue={CUE}
        styles={DOC.styles}
        onChange={onChange}
        onCommit={onCommit}
      />
    );

    const textarea = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    textarea.focus();
    await userEvent.keyboard('{Enter}');

    expect(onCommit).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says which row a multi-row selection actually edits', () => {
    render(<CueEditBox cue={CUE} styles={DOC.styles} selectionCount={3} />);
    expect(screen.getByTestId('cue-edit-hint')).toHaveTextContent('3');
  });

  it('locks every control when read-only', () => {
    render(<CueEditBox cue={CUE} styles={DOC.styles} readOnly />);
    expect(screen.getByTestId('cue-text-editor')).toBeDisabled();
    expect(screen.getByTestId('cue-tag-b')).toBeDisabled();
    expect(screen.getByTestId('cue-start')).toBeDisabled();
  });
});

describe('CueEditBox reading speed', () => {
  it('counts only the characters that reach the screen', () => {
    const tagged = {...CUE, text: '{\\b1}첫 줄{\\b0}'};
    render(<CueEditBox cue={tagged} styles={DOC.styles} />);
    expect(screen.getByTestId('cue-char-count')).toHaveTextContent('3');
  });

  it('flags a cue nobody can read in time', () => {
    const fast = {...CUE, start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'};
    render(<CueEditBox cue={fast} styles={DOC.styles} />);
    expect(screen.getByTestId('cue-cps-badge')).toHaveAttribute(
      'data-cps-level',
      'danger'
    );
  });

  it('hides the badge where reading speed means nothing', () => {
    const comment = {...CUE, kind: 'comment' as const};
    render(<CueEditBox cue={comment} styles={DOC.styles} />);
    expect(screen.queryByTestId('cue-cps-badge')).not.toBeInTheDocument();
  });
});
