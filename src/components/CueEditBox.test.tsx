import {render, screen} from '@testing-library/react';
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
    expect(screen.queryByTestId('cue-start')).not.toBeInTheDocument();
  });

  it('shows every field of the active cue', () => {
    render(<CueEditBox cue={CUE} styles={DOC.styles} />);
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
    expect(screen.getByTestId('cue-end')).toHaveValue('0:00:04.00');
    expect(screen.getByTestId('cue-duration')).toHaveValue('0:00:03.00');
    expect(screen.getByTestId('cue-layer')).toHaveValue(1);
    expect(screen.getByTestId('cue-actor')).toHaveValue('나레이터');
    expect(screen.getByTestId('cue-marginL')).toHaveValue(10);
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

  it('locks every control when read-only', () => {
    render(<CueEditBox cue={CUE} styles={DOC.styles} readOnly />);
    expect(screen.getByTestId('cue-start')).toBeDisabled();
    expect(screen.getByTestId('cue-layer')).toBeDisabled();
  });
});
