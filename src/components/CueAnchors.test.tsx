import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import CueAnchors from '@/components/CueAnchors';
import {parseAssDocument} from '@/lib/document';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,30,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,{\\b1}아래{\\b0} 가운데
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,{\\pos(100,200)}찍은 자리
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,{\\move(10,20,30,40)}움직임
`);
const RES = {width: 1280, height: 720};
const [bottom, placed, moving] = DOC.cues;

// 상자는 640×360 — 미리보기의 1px 이 문서의 2 다.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 640,
    bottom: 360,
    width: 640,
    height: 360,
    toJSON: () => ({}),
  } as DOMRect);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    callback(0);
    return 1;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderAnchors(props: Partial<Parameters<typeof CueAnchors>[0]> = {}) {
  const handlers = {onSelect: vi.fn(), onDraft: vi.fn(), onMove: vi.fn()};
  render(
    <CueAnchors
      cues={DOC.cues}
      styles={DOC.styles}
      playRes={RES}
      selectedId={bottom.id}
      {...handlers}
      {...props}
    />
  );
  return handlers;
}

function anchor(id: string) {
  return screen
    .getAllByTestId('cue-anchor')
    .find(el => el.dataset.cueId === id) as HTMLElement;
}

describe('CueAnchors', () => {
  it('puts a handle at each line anchor, filled for the selected line', () => {
    renderAnchors();
    const handle = anchor(bottom.id);
    expect(handle.style.left).toBe('50%');
    expect(handle.style.top).toBe(`${(680 / 720) * 100}%`);
    expect(handle).toHaveAttribute('data-selected', 'true');
    expect(handle).toHaveAccessibleName('Anchor: 아래 가운데');
    expect(anchor(placed.id)).not.toHaveAttribute('data-selected');
    expect(anchor(placed.id).style.left).toBe(`${(100 / 1280) * 100}%`);
  });

  it('selects a line from its hollow handle', () => {
    const handlers = renderAnchors();
    fireEvent.pointerDown(anchor(placed.id), {button: 0, clientX: 10, clientY: 10});
    expect(handlers.onSelect).toHaveBeenCalledWith(placed.id);
    expect(handlers.onMove).not.toHaveBeenCalled();
  });

  it('drags the selected handle into \\pos, drafting on the way', () => {
    const handlers = renderAnchors();
    const handle = anchor(bottom.id);
    fireEvent.pointerDown(handle, {
      button: 0,
      clientX: 320,
      clientY: 340,
      pointerId: 1,
    });
    fireEvent.pointerMove(handle, {clientX: 330, clientY: 330, pointerId: 1});
    expect(handlers.onDraft).toHaveBeenLastCalledWith(bottom.id, {x: 660, y: 660});
    expect(handle).toHaveAttribute('data-x', '660');
    fireEvent.pointerUp(handle, {clientX: 330, clientY: 330, pointerId: 1});

    expect(handlers.onMove).toHaveBeenCalledWith(bottom.id, {x: 660, y: 660});
    expect(handlers.onDraft).toHaveBeenLastCalledWith(bottom.id, null);
  });

  it('keeps to one axis with Shift and ignores a tiny move', () => {
    const handlers = renderAnchors();
    const handle = anchor(bottom.id);
    fireEvent.pointerDown(handle, {button: 0, clientX: 0, clientY: 0, pointerId: 1});
    fireEvent.pointerMove(handle, {clientX: 1, clientY: 1, pointerId: 1});
    fireEvent.pointerUp(handle, {clientX: 1, clientY: 1, pointerId: 1});
    expect(handlers.onMove).not.toHaveBeenCalled();

    fireEvent.pointerDown(handle, {button: 0, clientX: 0, clientY: 0, pointerId: 1});
    fireEvent.pointerMove(handle, {
      clientX: 20,
      clientY: -5,
      shiftKey: true,
      pointerId: 1,
    });
    fireEvent.pointerUp(handle, {clientX: 20, clientY: -5, pointerId: 1});
    expect(handlers.onMove).toHaveBeenCalledWith(bottom.id, {x: 680, y: 680});
  });

  it('drops the drag on Escape', () => {
    const handlers = renderAnchors();
    const handle = anchor(bottom.id);
    fireEvent.pointerDown(handle, {button: 0, clientX: 0, clientY: 0, pointerId: 1});
    fireEvent.pointerMove(handle, {clientX: 50, clientY: 0, pointerId: 1});
    act(() => {
      fireEvent.keyDown(window, {key: 'Escape'});
    });
    expect(handlers.onDraft).toHaveBeenLastCalledWith(bottom.id, null);
    fireEvent.pointerUp(handle, {clientX: 50, clientY: 0, pointerId: 1});
    expect(handlers.onMove).not.toHaveBeenCalled();
  });

  it('nudges a focused handle with the arrows', () => {
    const handlers = renderAnchors({selectedId: placed.id});
    const handle = anchor(placed.id);
    fireEvent.keyDown(handle, {key: 'ArrowRight'});
    fireEvent.keyDown(handle, {key: 'ArrowUp', shiftKey: true});
    expect(handlers.onMove).toHaveBeenNthCalledWith(1, placed.id, {x: 101, y: 200});
    expect(handlers.onMove).toHaveBeenNthCalledWith(2, placed.id, {x: 100, y: 190});
  });

  it('does not move a line that uses \\move, nor when read-only', () => {
    const handlers = renderAnchors({selectedId: moving.id});
    const handle = anchor(moving.id);
    expect(handle).toHaveAttribute('data-locked', 'true');
    fireEvent.pointerDown(handle, {button: 0, clientX: 0, clientY: 0, pointerId: 1});
    fireEvent.pointerMove(handle, {clientX: 50, clientY: 0, pointerId: 1});
    fireEvent.pointerUp(handle, {clientX: 50, clientY: 0, pointerId: 1});
    fireEvent.keyDown(handle, {key: 'ArrowRight'});
    expect(handlers.onMove).not.toHaveBeenCalled();
  });

  it('only selects when read-only', () => {
    const handlers = renderAnchors({readOnly: true});
    const handle = anchor(bottom.id);
    fireEvent.pointerDown(handle, {button: 0, clientX: 0, clientY: 0, pointerId: 1});
    fireEvent.pointerMove(handle, {clientX: 50, clientY: 0, pointerId: 1});
    fireEvent.pointerUp(handle, {clientX: 50, clientY: 0, pointerId: 1});
    fireEvent.keyDown(handle, {key: 'ArrowRight'});
    expect(handlers.onMove).not.toHaveBeenCalled();
  });
});
