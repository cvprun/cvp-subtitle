import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {parseAssDocument} from '@/lib/document';

import CueInspector from '@/components/CueInspector';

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

describe('CueInspector', () => {
  it('shows every field of the active cue', () => {
    render(<CueInspector cue={CUE} styles={DOC.styles} />);
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
    expect(screen.getByTestId('cue-end')).toHaveValue('0:00:04.00');
    expect(screen.getByTestId('cue-duration')).toHaveValue('0:00:03.00');
    expect(screen.getByTestId('cue-layer')).toHaveValue(1);
    expect(screen.getByTestId('cue-actor')).toHaveValue('나레이터');
    expect(screen.getByTestId('cue-marginL')).toHaveValue(10);
  });

  it('commits a time only once the field is left', async () => {
    const onChange = vi.fn();
    render(<CueInspector cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-start'));
    await userEvent.type(screen.getByTestId('cue-start'), '0:00:02.50');
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith({start: 2.5, end: 4});
  });

  it('reverts a time it cannot read', async () => {
    const onChange = vi.fn();
    render(<CueInspector cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-start'));
    await userEvent.type(screen.getByTestId('cue-start'), '아무말');
    await userEvent.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
  });

  it('moves the end when the duration changes, never the start', async () => {
    const onChange = vi.fn();
    render(<CueInspector cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-duration'));
    await userEvent.type(screen.getByTestId('cue-duration'), '0:00:05.00');
    await userEvent.tab();

    expect(onChange).toHaveBeenCalledWith({end: 6});
  });

  it('turns the cue into a comment', async () => {
    const onChange = vi.fn();
    render(<CueInspector cue={CUE} styles={DOC.styles} onChange={onChange} />);

    await userEvent.click(screen.getByTestId('cue-comment'));
    expect(onChange).toHaveBeenCalledWith({kind: 'comment'});
  });

  it('keeps an unchanged effect name from replacing the parsed effect', async () => {
    const onChange = vi.fn();
    const banner = {
      ...CUE,
      effect: {name: 'banner', delay: 5, leftToRight: 0, fadeAwayWidth: 0},
    };
    render(<CueInspector cue={banner} styles={DOC.styles} onChange={onChange} />);

    await userEvent.click(screen.getByTestId('cue-effect'));
    await userEvent.tab();
    // 이름을 그대로 두고 떠났으니 delay 같은 파라미터가 살아남는다.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears the effect when the field is emptied', async () => {
    const onChange = vi.fn();
    const withEffect = {...CUE, effect: {name: 'karaoke'}};
    render(<CueInspector cue={withEffect} styles={DOC.styles} onChange={onChange} />);

    await userEvent.clear(screen.getByTestId('cue-effect'));
    await userEvent.tab();
    expect(onChange).toHaveBeenCalledWith({effect: undefined});
  });

  it('locks every control when read-only', () => {
    render(<CueInspector cue={CUE} styles={DOC.styles} readOnly />);
    expect(screen.getByTestId('cue-start')).toBeDisabled();
    expect(screen.getByTestId('cue-layer')).toBeDisabled();
  });

  it('stamps the playhead into the start and the end', async () => {
    const onChange = vi.fn();
    render(
      <CueInspector cue={CUE} styles={DOC.styles} currentTime={2} onChange={onChange} />
    );
    await userEvent.click(screen.getByTestId('cue-start-to-playhead'));
    expect(onChange).toHaveBeenLastCalledWith({start: 2, end: 4});

    await userEvent.click(screen.getByTestId('cue-end-to-playhead'));
    expect(onChange).toHaveBeenLastCalledWith({end: 2, start: 1});
  });

  it('folds the rarer fields under advanced', () => {
    render(<CueInspector cue={CUE} styles={DOC.styles} />);
    const advanced = screen.getByTestId('cue-advanced');
    expect(advanced.tagName).toBe('DETAILS');
    expect(advanced).not.toHaveAttribute('open');
    expect(advanced).toContainElement(screen.getByTestId('cue-layer'));
    expect(advanced).toContainElement(screen.getByTestId('cue-comment'));
    // 시간과 스타일은 접지 않는다.
    expect(advanced).not.toContainElement(screen.getByTestId('cue-start'));
    expect(advanced).not.toContainElement(screen.getByTestId('cue-style'));
  });

  it('labels the time fields', () => {
    render(<CueInspector cue={CUE} styles={DOC.styles} />);
    expect(screen.getByLabelText('Start', {selector: 'input'})).toBe(
      screen.getByTestId('cue-start')
    );
    expect(screen.getByLabelText('Duration', {selector: 'input'})).toBe(
      screen.getByTestId('cue-duration')
    );
  });
});

describe('CueInspector reading speed', () => {
  it('counts only the characters that reach the screen', () => {
    render(<CueInspector cue={{...CUE, text: '{\\b1}첫 줄{\\b0}'}} />);
    expect(screen.getByTestId('cue-inspector-chars')).toHaveTextContent('3');
  });

  it('flags a cue nobody can read in time', () => {
    const fast = {...CUE, start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'};
    render(<CueInspector cue={fast} />);
    expect(screen.getByTestId('cue-inspector-cps')).toHaveAttribute(
      'data-cps-level',
      'danger'
    );
  });

  it('shows no speed where reading speed means nothing', () => {
    render(<CueInspector cue={{...CUE, kind: 'comment'}} />);
    expect(screen.getByTestId('cue-inspector-cps')).toHaveTextContent('—');
  });
});

describe('CueInspector position and fade', () => {
  const RES = {width: 1280, height: 720};

  function open(text: string, props: Partial<Parameters<typeof CueInspector>[0]> = {}) {
    const onChange = vi.fn();
    render(
      <CueInspector
        cue={{...CUE, text}}
        styles={DOC.styles}
        playRes={RES}
        onChange={onChange}
        {...props}
      />
    );
    return onChange;
  }

  it('shows the style alignment and an anchored placeholder without tags', () => {
    open('첫 줄');
    expect(screen.getByTestId('cue-alignment-2')).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByTestId('cue-position-source')).toHaveAttribute(
      'data-source',
      'style'
    );
    expect(screen.queryByTestId('cue-position-reset')).toBeNull();
    // 가운데 아래: 가로 가운데, 세로는 이 줄의 세로 여백(30) 위.
    expect(screen.getByTestId('cue-position-x')).toHaveAttribute('placeholder', '640');
    expect(screen.getByTestId('cue-position-y')).toHaveAttribute('placeholder', '690');
  });

  it('writes the alignment and drops it again for the style value', async () => {
    const onChange = open('첫 줄');
    await userEvent.click(screen.getByTestId('cue-alignment-7'));
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\an7}첫 줄'});
  });

  it('drops the alignment tag when the style alignment is picked', async () => {
    const onChange = open('{\\an7}첫 줄');
    expect(screen.getByTestId('cue-position-source')).toHaveAttribute(
      'data-source',
      'line'
    );
    await userEvent.click(screen.getByTestId('cue-alignment-2'));
    expect(onChange).toHaveBeenLastCalledWith({text: '첫 줄'});
  });

  it('writes \\pos from one axis, keeping the anchor for the other', async () => {
    const onChange = open('첫 줄');
    await userEvent.type(screen.getByTestId('cue-position-x'), '100{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\pos(100,690)}첫 줄'});
  });

  it('edits and clears an existing \\pos', async () => {
    const onChange = open('{\\b1\\pos(24,300)}첫 줄');
    const y = screen.getByTestId('cue-position-y');
    expect(y).toHaveValue('300');
    await userEvent.clear(y);
    await userEvent.type(y, '310{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\b1\\pos(24,310)}첫 줄'});

    await userEvent.clear(screen.getByTestId('cue-position-x'));
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\b1}첫 줄'});
  });

  it('goes back to the style with one button', async () => {
    const onChange = open('{\\an8\\pos(1,2)}첫 줄');
    await userEvent.click(screen.getByTestId('cue-position-reset'));
    expect(onChange).toHaveBeenLastCalledWith({text: '첫 줄'});
  });

  it('locks the position of a moving line and says why', () => {
    open('{\\move(0,0,100,100)}첫 줄');
    expect(screen.getByTestId('cue-position-x')).toBeDisabled();
    expect(screen.getByTestId('cue-position-move')).toBeInTheDocument();
  });

  it('writes the fade and removes it when both ends are zero', async () => {
    const onChange = open('첫 줄');
    await userEvent.click(screen.getByText('Fade'));
    await userEvent.type(screen.getByTestId('cue-fade-in'), '200{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\fad(200,0)}첫 줄'});
  });

  it('opens with the line fade and clears it at zero', async () => {
    const onChange = open('{\\fad(200,300)}첫 줄');
    expect(screen.getByTestId('cue-inspector-fade')).toHaveAttribute('open');
    expect(screen.getByTestId('cue-fade-out')).toHaveValue('300');
    await userEvent.clear(screen.getByTestId('cue-fade-out'));
    await userEvent.type(screen.getByTestId('cue-fade-out'), '0{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\fad(200,0)}첫 줄'});
  });

  it('leaves a seven-value \\fade to the text', () => {
    open('{\\fade(255,0,255,0,100,200,300)}첫 줄');
    expect(screen.getByTestId('cue-fade-in')).toBeDisabled();
    expect(screen.getByTestId('cue-fade-complex')).toBeInTheDocument();
  });

  it('follows a new text from outside', () => {
    const {rerender} = render(
      <CueInspector cue={{...CUE, text: '{\\pos(1,2)}a'}} styles={DOC.styles} />
    );
    rerender(
      <CueInspector cue={{...CUE, text: '{\\pos(5,6)}a'}} styles={DOC.styles} />
    );
    expect(screen.getByTestId('cue-position-x')).toHaveValue('5');
  });
});
