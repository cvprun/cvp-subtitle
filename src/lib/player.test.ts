import {describe, expect, it} from 'vitest';

import {
  DEFAULT_FRAME_SECONDS,
  estimateFrameDuration,
  nextCue,
  previousCue,
  stepFrame,
} from '@/lib/player';

const CUES = [
  {id: 'a', start: 1},
  {id: 'b', start: 3},
  {id: 'c', start: 5},
];

describe('previous and next cue', () => {
  it('finds the cue before the playhead, skipping one that just began', () => {
    expect(previousCue(CUES, 4)?.id).toBe('b');
    expect(previousCue(CUES, 3.1)?.id).toBe('a');
    expect(previousCue(CUES, 1)).toBeNull();
  });

  it('finds the cue after the playhead', () => {
    expect(nextCue(CUES, 3)?.id).toBe('c');
    expect(nextCue(CUES, 0)?.id).toBe('a');
    expect(nextCue(CUES, 5)).toBeNull();
  });

  it('does not depend on the order of the list', () => {
    expect(previousCue([...CUES].reverse(), 6)?.id).toBe('c');
    expect(nextCue([...CUES].reverse(), 2)?.id).toBe('b');
  });
});

describe('frames', () => {
  it('takes the median frame interval and falls back to 30fps', () => {
    expect(estimateFrameDuration([])).toBe(DEFAULT_FRAME_SECONDS);
    expect(estimateFrameDuration([0.04, 0.04, 2, 0.04, -1])).toBe(0.04);
    expect(estimateFrameDuration([0.04, 0.05])).toBeCloseTo(0.045);
  });

  it('steps one frame and stays inside the video', () => {
    expect(stepFrame(1, 0.04, 1)).toBe(1.04);
    expect(stepFrame(1, 0.04, -1)).toBe(0.96);
    // 프레임 가운데에서도 다음 프레임의 시작으로 간다.
    expect(stepFrame(1.01, 0.04, 1)).toBe(1.04);
    expect(stepFrame(0, 0.04, -1)).toBe(0);
    expect(stepFrame(9.99, 0.04, 1, 10)).toBe(10);
  });
});
