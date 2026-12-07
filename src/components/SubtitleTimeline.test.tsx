import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {parseAssDocument} from '@/lib/document';

import SubtitleTimeline from '@/components/SubtitleTimeline';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,첫 줄
Dialogue: 0,0:00:02.00,0:00:05.00,Default,,0000,0000,0000,,겹치는 줄
Comment: 0,0:00:08.00,0:00:09.00,Default,,0000,0000,0000,,메모
`);

/** jsdom 은 레이아웃이 없으므로 눈금자 폭을 고정해 픽셀 계산을 결정적으로 만든다. */
function stubRulerGeometry() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 600,
    bottom: 100,
    width: 600,
    height: 100,
    toJSON: () => ({}),
  } as DOMRect);
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('SubtitleTimeline', () => {
  it('draws one block per cue', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} />);
    expect(screen.getAllByTestId('timeline-cue')).toHaveLength(3);
  });

  it('stacks overlapping cues on separate lanes', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} />);
    const blocks = screen.getAllByTestId('timeline-cue');
    // 1-3s and 2-5s overlap, so the second one sits a lane lower.
    expect(blocks[0].style.top).not.toBe(blocks[1].style.top);
    // 8-9s clears both, so it goes back to the first lane.
    expect(blocks[2].style.top).toBe(blocks[0].style.top);
  });

  it('positions a block from its timing at the current scale', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} />);
    const first = screen.getAllByTestId('timeline-cue')[0];
    // default scale is 20px/s → 1s starts at 20px and 2s long is 40px wide
    expect(first.style.left).toBe('20px');
    expect(first.style.width).toBe('40px');
  });

  it('moves the playhead with the current time', () => {
    const {rerender} = render(
      <SubtitleTimeline cues={DOC.cues} duration={10} currentTime={1} />
    );
    expect(screen.getByTestId('timeline-playhead').style.left).toBe('20px');

    rerender(<SubtitleTimeline cues={DOC.cues} duration={10} currentTime={3} />);
    expect(screen.getByTestId('timeline-playhead').style.left).toBe('60px');
  });

  it('seeks when the ruler is pressed', () => {
    stubRulerGeometry();
    const onSeek = vi.fn();
    render(<SubtitleTimeline cues={DOC.cues} duration={10} onSeek={onSeek} />);

    fireEvent.pointerDown(screen.getByTestId('timeline-ruler'), {clientX: 80});
    expect(onSeek).toHaveBeenCalledWith(4); // 80px / 20px per second
  });

  it('rescales the blocks when zooming', async () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} />);
    const before = screen.getAllByTestId('timeline-cue')[0].style.width;

    await userEvent.click(screen.getByTestId('timeline-zoom-in'));
    const after = screen.getAllByTestId('timeline-cue')[0].style.width;
    expect(parseFloat(after)).toBeGreaterThan(parseFloat(before));
  });

  it('commits a move once, at the end of the drag', () => {
    const onCommit = vi.fn();
    render(<SubtitleTimeline cues={DOC.cues} duration={20} onCommit={onCommit} />);
    const block = screen.getAllByTestId('timeline-cue')[0];

    fireEvent.pointerDown(block, {clientX: 100, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 120, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 140, pointerId: 1});
    // Nothing is written to the document mid-drag, so undo sees one step.
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.pointerUp(block, {clientX: 140, pointerId: 1});
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(DOC.cues[0].id, {start: 3, end: 5});
  });

  it('selects the cue it is about to drag', () => {
    const onSelect = vi.fn();
    render(<SubtitleTimeline cues={DOC.cues} duration={20} onSelect={onSelect} />);
    fireEvent.pointerDown(screen.getAllByTestId('timeline-cue')[0], {
      clientX: 100,
      pointerId: 1,
    });
    expect(onSelect).toHaveBeenCalledWith(DOC.cues[0].id);
  });

  it('resizes from the end handle without moving the start', () => {
    const onCommit = vi.fn();
    render(<SubtitleTimeline cues={DOC.cues} duration={20} onCommit={onCommit} />);
    const handle = screen.getAllByTestId('timeline-resize-end')[0];

    fireEvent.pointerDown(handle, {clientX: 100, pointerId: 1});
    fireEvent.pointerMove(handle, {clientX: 140, pointerId: 1});
    fireEvent.pointerUp(handle, {clientX: 140, pointerId: 1});

    expect(onCommit).toHaveBeenCalledWith(DOC.cues[0].id, {start: 1, end: 5});
  });

  it('does not commit a drag that never moved', () => {
    const onCommit = vi.fn();
    render(<SubtitleTimeline cues={DOC.cues} duration={20} onCommit={onCommit} />);
    const block = screen.getAllByTestId('timeline-cue')[0];

    fireEvent.pointerDown(block, {clientX: 100, pointerId: 1});
    fireEvent.pointerUp(block, {clientX: 100, pointerId: 1});
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('ignores drags in read-only mode', () => {
    const onCommit = vi.fn();
    render(
      <SubtitleTimeline cues={DOC.cues} duration={20} readOnly onCommit={onCommit} />
    );
    const block = screen.getAllByTestId('timeline-cue')[0];

    fireEvent.pointerDown(block, {clientX: 100, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 200, pointerId: 1});
    fireEvent.pointerUp(block, {clientX: 200, pointerId: 1});
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('timeline-resize-end')).toHaveLength(0);
  });

  it('marks the selected cue', () => {
    render(
      <SubtitleTimeline cues={DOC.cues} duration={10} selectedId={DOC.cues[1].id} />
    );
    const blocks = screen.getAllByTestId('timeline-cue');
    expect(blocks[1]).toHaveAttribute('data-selected');
    expect(blocks[0]).not.toHaveAttribute('data-selected');
  });

  it('shows an empty note with no cues', () => {
    render(<SubtitleTimeline cues={[]} duration={10} />);
    expect(screen.getByTestId('timeline-empty')).toBeInTheDocument();
  });
});
