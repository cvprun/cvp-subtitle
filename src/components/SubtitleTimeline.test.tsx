import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {parseAssDocument} from '@/lib/document';
import {createShapeTrack, putKeyframe, type ShapeTrack} from '@/lib/shapes';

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

const SHAPE: ShapeTrack = putKeyframe(
  {
    ...createShapeTrack(
      'rectangle',
      [
        {x: 0, y: 0},
        {x: 10, y: 10},
      ],
      2
    ),
    name: 'highlight',
  },
  6,
  [
    {x: 5, y: 5},
    {x: 15, y: 15},
  ]
);

describe('SubtitleTimeline shape lane', () => {
  it('draws no shape lane unless shapes are given', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} />);
    expect(screen.queryByTestId('timeline-shape-lane')).not.toBeInTheDocument();
  });

  it('says so when there are no shapes yet', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} shapeTracks={[]} />);
    expect(screen.getByTestId('shape-empty')).toBeInTheDocument();
  });

  it('draws a bar from the first to the last keyframe and a diamond per key', () => {
    render(<SubtitleTimeline cues={DOC.cues} duration={10} shapeTracks={[SHAPE]} />);
    expect(screen.getAllByTestId('shape-track')).toHaveLength(1);
    const bar = screen.getByTestId('shape-track-bar');
    // 20 px/s 기본 배율: 2초에서 6초까지.
    expect(bar.style.left).toBe('40px');
    expect(bar.style.width).toBe('80px');
    expect(bar).toHaveTextContent('highlight');
    const keys = screen.getAllByTestId('shape-keyframe');
    expect(keys.map(key => key.style.left)).toEqual(['40px', '120px']);
  });

  it('picks the shape from its bar', async () => {
    const onSelectShape = vi.fn();
    const onSeek = vi.fn();
    render(
      <SubtitleTimeline
        cues={DOC.cues}
        duration={10}
        shapeTracks={[SHAPE]}
        onSelectShape={onSelectShape}
        onSeek={onSeek}
      />
    );
    await userEvent.click(screen.getByTestId('shape-track-bar'));
    expect(onSelectShape).toHaveBeenCalledWith(SHAPE.id);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('picks the shape and seeks from a diamond', async () => {
    const onSelectShape = vi.fn();
    const onSeek = vi.fn();
    render(
      <SubtitleTimeline
        cues={DOC.cues}
        duration={10}
        shapeTracks={[SHAPE]}
        onSelectShape={onSelectShape}
        onSeek={onSeek}
      />
    );
    await userEvent.click(screen.getAllByTestId('shape-keyframe')[1]);
    expect(onSelectShape).toHaveBeenCalledWith(SHAPE.id);
    expect(onSeek).toHaveBeenCalledWith(6);
  });

  it('marks the selected shape', () => {
    render(
      <SubtitleTimeline
        cues={DOC.cues}
        duration={10}
        shapeTracks={[SHAPE]}
        selectedShapeId={SHAPE.id}
      />
    );
    expect(screen.getByTestId('shape-track')).toHaveAttribute('data-selected', 'true');
  });
});

describe('SubtitleTimeline block text', () => {
  it('shows the words without tags', () => {
    const [cue] = DOC.cues;
    render(
      <SubtitleTimeline
        cues={[{...cue, text: '{\\b1}굵게{\\b0}\\N둘째'}]}
        duration={10}
      />
    );
    expect(screen.getByTestId('timeline-cue')).toHaveTextContent('굵게 둘째');
  });
});

describe('SubtitleTimeline shape drags', () => {
  function renderLane(props: Partial<Parameters<typeof SubtitleTimeline>[0]> = {}) {
    const handlers = {
      onMoveShapeKeyframe: vi.fn(),
      onShiftShapeTrack: vi.fn(),
      onRemoveShapeKeyframe: vi.fn(),
      onShapeDraft: vi.fn(),
      onSelectShape: vi.fn(),
      onSeek: vi.fn(),
    };
    render(
      <SubtitleTimeline
        cues={DOC.cues}
        duration={10}
        shapeTracks={[SHAPE]}
        {...handlers}
        {...props}
      />
    );
    return handlers;
  }

  function drag(el: HTMLElement, from: number, to: number) {
    fireEvent.pointerDown(el, {clientX: from, pointerId: 1, button: 0});
    fireEvent.pointerMove(el, {clientX: (from + to) / 2, pointerId: 1});
    fireEvent.pointerMove(el, {clientX: to, pointerId: 1});
  }

  it('moves a keyframe by dragging its diamond, drafting on the way', () => {
    const handlers = renderLane();
    const key = screen.getAllByTestId('shape-keyframe')[1];
    // 20 px/s — 40px 왼쪽은 2초 앞이다.
    drag(key, 200, 160);
    expect(handlers.onShapeDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({id: SHAPE.id})
    );
    expect(screen.getAllByTestId('shape-keyframe')[1].style.left).toBe('80px');
    fireEvent.pointerUp(key, {clientX: 160, pointerId: 1});

    expect(handlers.onMoveShapeKeyframe).toHaveBeenCalledWith(SHAPE.id, 6, 4);
    expect(handlers.onShapeDraft).toHaveBeenLastCalledWith(null);
    // 끈 뒤의 click 은 누르기가 아니다.
    fireEvent.click(key);
    expect(handlers.onSeek).not.toHaveBeenCalled();
  });

  it('snaps a keyframe to a cue edge and stops at its neighbour', () => {
    const handlers = renderLane();
    const key = screen.getAllByTestId('shape-keyframe')[1];
    // 6 - 0.9 = 5.1 → 둘째 줄의 끝(5초)에 붙는다.
    drag(key, 200, 182);
    fireEvent.pointerUp(key, {clientX: 182, pointerId: 1});
    expect(handlers.onMoveShapeKeyframe).toHaveBeenLastCalledWith(SHAPE.id, 6, 5);

    drag(key, 200, 0);
    fireEvent.pointerUp(key, {clientX: 0, pointerId: 1});
    expect(handlers.onMoveShapeKeyframe).toHaveBeenLastCalledWith(SHAPE.id, 6, 2.001);
  });

  it('shifts the whole track by dragging its bar', () => {
    const handlers = renderLane();
    const bar = screen.getByTestId('shape-track-bar');
    drag(bar, 100, 120);
    expect(bar).toHaveAttribute('data-dragging', 'true');
    fireEvent.pointerUp(bar, {clientX: 120, pointerId: 1});
    expect(handlers.onShiftShapeTrack).toHaveBeenCalledWith(SHAPE.id, 1);
    expect(handlers.onMoveShapeKeyframe).not.toHaveBeenCalled();
  });

  it('treats a tiny move as a press', async () => {
    const handlers = renderLane();
    const bar = screen.getByTestId('shape-track-bar');
    fireEvent.pointerDown(bar, {clientX: 100, pointerId: 1, button: 0});
    fireEvent.pointerMove(bar, {clientX: 102, pointerId: 1});
    fireEvent.pointerUp(bar, {clientX: 102, pointerId: 1});
    fireEvent.click(bar);
    expect(handlers.onShiftShapeTrack).not.toHaveBeenCalled();
    expect(handlers.onShapeDraft).not.toHaveBeenCalled();
    expect(handlers.onSelectShape).toHaveBeenCalledWith(SHAPE.id);
  });

  it('drops the drag on Escape', () => {
    const handlers = renderLane();
    const key = screen.getAllByTestId('shape-keyframe')[1];
    drag(key, 200, 160);
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(handlers.onShapeDraft).toHaveBeenLastCalledWith(null);
    expect(screen.getAllByTestId('shape-keyframe')[1].style.left).toBe('120px');
    fireEvent.pointerUp(key, {clientX: 160, pointerId: 1});
    expect(handlers.onMoveShapeKeyframe).not.toHaveBeenCalled();
  });

  it('moves a focused diamond with the arrows and deletes it', () => {
    const handlers = renderLane();
    const key = screen.getAllByTestId('shape-keyframe')[1];
    key.focus();
    fireEvent.keyDown(key, {key: 'ArrowLeft'});
    fireEvent.keyDown(key, {key: 'ArrowRight', shiftKey: true});
    fireEvent.keyDown(key, {key: 'Delete'});
    const moves = handlers.onMoveShapeKeyframe.mock.calls;
    expect(moves[0][2]).toBeCloseTo(5.9);
    expect(moves[1][2]).toBe(7);
    expect(handlers.onRemoveShapeKeyframe).toHaveBeenCalledWith(SHAPE.id, 6);
  });

  it('keeps the last keyframe and does not drag when read-only', () => {
    const lone = {...SHAPE, keyframes: [SHAPE.keyframes[0]]};
    const handlers = renderLane({shapeTracks: [lone], readOnly: true});
    const key = screen.getByTestId('shape-keyframe');
    drag(key, 40, 80);
    fireEvent.pointerUp(key, {clientX: 80, pointerId: 1});
    fireEvent.keyDown(key, {key: 'Delete'});
    expect(handlers.onMoveShapeKeyframe).not.toHaveBeenCalled();
    expect(handlers.onRemoveShapeKeyframe).not.toHaveBeenCalled();
  });
});
