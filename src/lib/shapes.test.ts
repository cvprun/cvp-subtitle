import {describe, expect, it} from 'vitest';

import {
  createShapeTrack,
  interpolateShape,
  keyframeRange,
  keyframeShapeAt,
  moveKeyframe,
  putKeyframe,
  rectangleCorners,
  removeKeyframe,
  setVertexCount,
  shapeToDrawing,
  shiftTrack,
  strokePath,
  trackSpan,
  type ShapeTrack,
} from '@/lib/shapes';

function track(overrides: Partial<ShapeTrack> = {}): ShapeTrack {
  return {
    ...createShapeTrack('polygon', [], 0),
    keyframes: [],
    ...overrides,
  };
}

describe('keyframeShapeAt', () => {
  const moving = track({
    keyframes: [
      {time: 1, points: [{x: 0, y: 0}]},
      {time: 3, points: [{x: 100, y: 200}]},
    ],
  });

  it('interpolates between keyframes', () => {
    expect(keyframeShapeAt(moving, 2)).toEqual([{x: 50, y: 100}]);
  });

  it('holds the nearest end outside the keyframes', () => {
    expect(keyframeShapeAt(moving, 0)).toEqual([{x: 0, y: 0}]);
    expect(keyframeShapeAt(moving, 9)).toEqual([{x: 100, y: 200}]);
  });

  it('lets a single-keyframe track gain a second keyframe', () => {
    const single = track({keyframes: [{time: 0, points: [{x: 5, y: 6}]}]});
    expect(interpolateShape(single, 2)).toBeNull();
    expect(keyframeShapeAt(single, 2)).toEqual([{x: 5, y: 6}]);
  });

  it('has no shape without keyframes', () => {
    expect(keyframeShapeAt(track({keyframes: []}), 1)).toBeNull();
  });
});

describe('interpolateShape', () => {
  const moving = track({
    keyframes: [
      {time: 1, points: [{x: 0, y: 0}]},
      {time: 3, points: [{x: 100, y: 200}]},
    ],
  });

  it('interpolates each vertex linearly between keyframes', () => {
    expect(interpolateShape(moving, 2)).toEqual([{x: 50, y: 100}]);
    expect(interpolateShape(moving, 1.5)).toEqual([{x: 25, y: 50}]);
  });

  it('returns the keyframe itself at its own time', () => {
    expect(interpolateShape(moving, 1)).toEqual([{x: 0, y: 0}]);
    expect(interpolateShape(moving, 3)).toEqual([{x: 100, y: 200}]);
  });

  it('draws nothing outside the keyframe span', () => {
    expect(interpolateShape(moving, 0.9)).toBeNull();
    expect(interpolateShape(moving, 3.1)).toBeNull();
  });

  it('shows a single-keyframe track only at that instant', () => {
    const single = track({keyframes: [{time: 2, points: [{x: 5, y: 5}]}]});
    expect(interpolateShape(single, 2)).toEqual([{x: 5, y: 5}]);
    expect(interpolateShape(single, 2.5)).toBeNull();
  });

  it('falls back to the earlier frame when vertex counts disagree', () => {
    const mismatched = track({
      keyframes: [
        {
          time: 0,
          points: [
            {x: 0, y: 0},
            {x: 1, y: 1},
          ],
        },
        {time: 2, points: [{x: 9, y: 9}]},
      ],
    });
    expect(interpolateShape(mismatched, 1)).toEqual([
      {x: 0, y: 0},
      {x: 1, y: 1},
    ]);
  });

  it('reports nothing for a track with no keyframes', () => {
    expect(interpolateShape(track(), 0)).toBeNull();
    expect(trackSpan(track())).toBeNull();
  });
});

describe('keyframe editing', () => {
  const base = track({
    kind: 'line',
    keyframes: [
      {
        time: 1,
        points: [
          {x: 0, y: 0},
          {x: 10, y: 0},
        ],
      },
    ],
  });

  it('adds a keyframe in time order', () => {
    const next = putKeyframe(base, 0.5, [
      {x: 1, y: 1},
      {x: 2, y: 2},
    ]);
    expect(next.keyframes.map(f => f.time)).toEqual([0.5, 1]);
  });

  it('overwrites a keyframe at the same time', () => {
    const next = putKeyframe(base, 1, [
      {x: 5, y: 5},
      {x: 6, y: 6},
    ]);
    expect(next.keyframes).toHaveLength(1);
    expect(next.keyframes[0].points[0]).toEqual({x: 5, y: 5});
  });

  it('removes a keyframe', () => {
    expect(removeKeyframe(base, 1).keyframes).toHaveLength(0);
  });

  it('applies a vertex count change to every keyframe', () => {
    const two = putKeyframe(base, 2, [
      {x: 20, y: 0},
      {x: 30, y: 0},
    ]);
    const three = setVertexCount(two, 3);
    // 보간이 성립하려면 모든 키프레임의 정점 수가 같아야 한다.
    expect(three.keyframes.map(f => f.points.length)).toEqual([3, 3]);

    const one = setVertexCount(three, 1);
    expect(one.keyframes.map(f => f.points.length)).toEqual([1, 1]);
  });
});

describe('geometry helpers', () => {
  it('expands two opposite corners into a rectangle', () => {
    expect(
      rectangleCorners([
        {x: 10, y: 20},
        {x: 30, y: 50},
      ])
    ).toEqual([
      {x: 10, y: 20},
      {x: 30, y: 20},
      {x: 30, y: 50},
      {x: 10, y: 50},
    ]);
  });

  it('turns a stroked path into a closed band twice the vertex count', () => {
    const band = strokePath(
      [
        {x: 0, y: 0},
        {x: 100, y: 0},
      ],
      10
    );
    expect(band).toHaveLength(4);
    // 수평선의 법선은 세로이므로 위아래로 5씩 벌어진다. 앞쪽 절반이 한쪽 변,
    // 뒤집힌 뒤쪽 절반이 반대 변이라 닫힌 띠가 된다.
    expect(band).toEqual([
      {x: 0, y: 5},
      {x: 100, y: 5},
      {x: 100, y: -5},
      {x: 0, y: -5},
    ]);
  });

  it('returns nothing for a path with a single point', () => {
    expect(strokePath([{x: 0, y: 0}], 10)).toEqual([]);
  });
});

describe('shapeToDrawing', () => {
  it('emits polygon commands relative to the bounding box origin', () => {
    const result = shapeToDrawing(
      'polygon',
      [
        {x: 100, y: 200},
        {x: 300, y: 200},
        {x: 300, y: 400},
      ],
      4
    );
    // libass 는 드로잉의 bbox 를 정렬 기준으로 잡으므로 절대좌표를 그대로 쓰면
    // 도형이 밀린다. 원점을 bbox 좌상단으로 옮겨 \pos 로 되돌려 놓는다.
    expect(result?.origin).toEqual({x: 100, y: 200});
    expect(result?.commands).toBe('m 0 0 l 200 0 200 200');
  });

  it('closes a rectangle into four corners', () => {
    const result = shapeToDrawing(
      'rectangle',
      [
        {x: 10, y: 10},
        {x: 40, y: 30},
      ],
      1
    );
    expect(result?.commands).toBe('m 0 0 l 30 0 30 20 0 20');
  });

  it('approximates a circle with four cubic segments', () => {
    const result = shapeToDrawing(
      'circle',
      [
        {x: 100, y: 100},
        {x: 140, y: 130},
      ],
      1
    );
    expect(result?.origin).toEqual({x: 60, y: 70});
    expect(result?.commands.match(/\bb /g)).toHaveLength(4);
    expect(result?.commands.startsWith('m 0 30')).toBe(true);
  });

  it('refuses a shape that lacks the vertices its kind needs', () => {
    expect(shapeToDrawing('polygon', [{x: 0, y: 0}], 1)).toBeNull();
    expect(shapeToDrawing('line', [{x: 0, y: 0}], 1)).toBeNull();
  });

  it('draws a point as a small filled circle', () => {
    const result = shapeToDrawing('point', [{x: 50, y: 50}], 6);
    expect(result?.commands.match(/\bb /g)).toHaveLength(4);
    expect(result?.origin).toEqual({x: 44, y: 44});
  });
});

describe('moving keyframes', () => {
  const track = () =>
    createShapeTrack('point', [{x: 0, y: 0}], 1, {
      keyframes: [
        {time: 1, points: [{x: 0, y: 0}]},
        {time: 2, points: [{x: 10, y: 0}]},
        {time: 3, points: [{x: 20, y: 0}]},
      ],
    });

  it('keeps a keyframe between its neighbours', () => {
    expect(keyframeRange(track(), 2)).toEqual({min: 1.001, max: 2.999});
    expect(keyframeRange(track(), 1)).toEqual({min: 0, max: 1.999});
    expect(keyframeRange(track(), 3).max).toBe(Infinity);
  });

  it('moves one keyframe and keeps its points', () => {
    const moved = moveKeyframe(track(), 2, 2.5);
    expect(moved.keyframes.map(frame => frame.time)).toEqual([1, 2.5, 3]);
    expect(moved.keyframes[1].points).toEqual([{x: 10, y: 0}]);
    // 이웃을 넘지 못한다.
    expect(moveKeyframe(track(), 2, 5).keyframes.map(frame => frame.time)).toEqual([
      1, 2.999, 3,
    ]);
    expect(moveKeyframe(track(), 1, -1).keyframes[0].time).toBe(0);
  });

  it('returns the same track for an unknown time or no move', () => {
    const original = track();
    expect(moveKeyframe(original, 9, 1)).toBe(original);
    expect(moveKeyframe(original, 2, 2)).toBe(original);
  });

  it('shifts every keyframe but never before zero', () => {
    expect(shiftTrack(track(), 0.5).keyframes.map(frame => frame.time)).toEqual([
      1.5, 2.5, 3.5,
    ]);
    expect(shiftTrack(track(), -5).keyframes.map(frame => frame.time)).toEqual([
      0, 1, 2,
    ]);
  });
});
