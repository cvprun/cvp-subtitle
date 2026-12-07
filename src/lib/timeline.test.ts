import {describe, expect, it} from 'vitest';

import type {AssCue} from '@/lib/document';

import {
  assignLanes,
  computeDrag,
  computeKeyframeDrag,
  computeTrackShift,
  laneCount,
  MIN_CUE_SECONDS,
  shapeSnapTargets,
  snapSeconds,
  snapTargetsFor,
  tickStep,
  tickTimes,
  timeToX,
  xToTime,
} from '@/lib/timeline';

function cue(id: string, start: number, end: number): AssCue {
  return {
    id,
    kind: 'dialogue',
    layer: 0,
    start,
    end,
    style: 'Default',
    name: '',
    marginL: 0,
    marginR: 0,
    marginV: 0,
    effect: undefined,
    text: '',
  };
}

describe('coordinate mapping', () => {
  it('maps time to pixels and back', () => {
    expect(timeToX(2.5, 40)).toBe(100);
    expect(xToTime(100, 40)).toBe(2.5);
  });

  it('treats a zero scale as time zero rather than dividing by zero', () => {
    expect(xToTime(100, 0)).toBe(0);
  });
});

describe('tickStep', () => {
  it('picks a coarser step as the timeline zooms out', () => {
    expect(tickStep(200)).toBeLessThan(tickStep(20));
    expect(tickStep(1)).toBeGreaterThanOrEqual(60);
  });

  it('keeps ticks at least 64px apart', () => {
    for (const pxPerSecond of [0.5, 2, 8, 32, 128, 512]) {
      expect(tickStep(pxPerSecond) * pxPerSecond).toBeGreaterThanOrEqual(64);
    }
  });

  it('lists ticks across the duration without float drift', () => {
    const times = tickTimes(5, 100); // step 1s at this scale
    expect(times).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('assignLanes', () => {
  it('keeps non-overlapping cues on one lane', () => {
    const lanes = assignLanes([cue('a', 0, 1), cue('b', 1, 2), cue('c', 2, 3)]);
    expect([...lanes.values()]).toEqual([0, 0, 0]);
    expect(laneCount(lanes)).toBe(1);
  });

  it('pushes an overlapping cue to the next lane', () => {
    const lanes = assignLanes([cue('a', 0, 5), cue('b', 1, 2), cue('c', 3, 4)]);
    expect(lanes.get('a')).toBe(0);
    expect(lanes.get('b')).toBe(1);
    // c overlaps a but not b, so it can reuse lane 1.
    expect(lanes.get('c')).toBe(1);
    expect(laneCount(lanes)).toBe(2);
  });

  it('stacks three simultaneous cues', () => {
    const lanes = assignLanes([cue('a', 0, 3), cue('b', 0, 3), cue('c', 0, 3)]);
    expect(laneCount(lanes)).toBe(3);
  });

  it('reports one lane for an empty timeline', () => {
    expect(laneCount(assignLanes([]))).toBe(1);
  });
});

describe('snapSeconds', () => {
  it('snaps to the nearest candidate inside the tolerance', () => {
    expect(snapSeconds(2.03, [1, 2, 3], 0.1)).toBe(2);
  });

  it('leaves the value alone when nothing is close enough', () => {
    expect(snapSeconds(2.5, [1, 2, 3], 0.1)).toBe(2.5);
  });

  it('excludes the dragged cue from its own snap targets', () => {
    const cues = [cue('a', 0, 1), cue('b', 2, 3)];
    expect(snapTargetsFor(cues, 'a', 5)).toEqual([2, 3, 5]);
  });
});

describe('computeDrag', () => {
  const base = cue('a', 2, 5);

  it('moves a cue while preserving its length', () => {
    expect(computeDrag('move', base, 1.5)).toEqual({start: 3.5, end: 6.5});
  });

  it('stops a move at zero instead of shrinking the cue', () => {
    expect(computeDrag('move', base, -10)).toEqual({start: 0, end: 3});
  });

  it('stops a move at the end of the video', () => {
    expect(computeDrag('move', base, 100, {maxSeconds: 10})).toEqual({
      start: 7,
      end: 10,
    });
  });

  it('resizes the start without crossing the end', () => {
    expect(computeDrag('resize-start', base, 10)).toEqual({
      start: 5 - MIN_CUE_SECONDS,
      end: 5,
    });
  });

  it('resizes the end without crossing the start', () => {
    expect(computeDrag('resize-end', base, -10)).toEqual({
      start: 2,
      end: 2 + MIN_CUE_SECONDS,
    });
  });

  it('clamps the end to the video duration', () => {
    expect(computeDrag('resize-end', base, 100, {maxSeconds: 8})).toEqual({
      start: 2,
      end: 8,
    });
  });

  it('snaps a move onto a neighbouring boundary', () => {
    const result = computeDrag('move', base, 0.97, {
      snapTargets: [3],
      snapTolerance: 0.1,
    });
    expect(result).toEqual({start: 3, end: 6});
  });

  it('snaps a resized edge too', () => {
    const result = computeDrag('resize-end', base, 0.04, {
      snapTargets: [5.1],
      snapTolerance: 0.1,
    });
    expect(result.end).toBe(5.1);
  });
});

describe('shape lane drags', () => {
  const tracks = [
    {
      id: 'a',
      kind: 'point' as const,
      name: 'a',
      color: '#ff0000',
      opacity: 1,
      strokeWidth: 4,
      stepMs: 100,
      layer: 0,
      keyframes: [
        {time: 1, points: [{x: 0, y: 0}]},
        {time: 2, points: [{x: 0, y: 0}]},
      ],
    },
    {
      id: 'b',
      kind: 'point' as const,
      name: 'b',
      color: '#00ff00',
      opacity: 1,
      strokeWidth: 4,
      stepMs: 100,
      layer: 0,
      keyframes: [{time: 5, points: [{x: 0, y: 0}]}],
    },
  ];
  const cues = [{start: 0.5, end: 1.5}];

  it('snaps to cues, the playhead and other keyframes', () => {
    expect(shapeSnapTargets(cues, tracks, {trackId: 'a', time: 1}, 3)).toEqual([
      0.5, 1.5, 2, 5, 3,
    ]);
    // 트랙 전체를 끌 때는 그 트랙의 키프레임이 빠진다.
    expect(shapeSnapTargets(cues, tracks, {trackId: 'a'})).toEqual([0.5, 1.5, 5]);
  });

  it('drags a keyframe with snapping inside its range', () => {
    expect(computeKeyframeDrag(1, 0.45, {snapTargets: [1.5], snapTolerance: 0.1})).toBe(
      1.5
    );
    expect(computeKeyframeDrag(1, 2, {max: 1.999})).toBe(1.999);
    expect(computeKeyframeDrag(1, -3)).toBe(0);
  });

  it('shifts a track by snapping whichever end is closer', () => {
    const span = {start: 1, end: 2};
    expect(
      computeTrackShift(span, 0.48, {snapTargets: [1.5], snapTolerance: 0.1})
    ).toBeCloseTo(0.5);
    expect(
      computeTrackShift(span, 2.97, {snapTargets: [5], snapTolerance: 0.1})
    ).toBeCloseTo(3);
    expect(computeTrackShift(span, -4)).toBe(-1);
  });
});
