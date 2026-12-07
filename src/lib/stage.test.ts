import {describe, expect, it} from 'vitest';

import {
  boxDeltaToDocument,
  DEFAULT_ASPECT,
  documentToFraction,
  fitBox,
  lockAxis,
  videoAspect,
} from '@/lib/stage';

describe('fitBox', () => {
  it('fills the width when the container is taller than the ratio', () => {
    expect(fitBox(1600, 1200, 16 / 9)).toEqual({width: 1600, height: 900});
  });

  it('fills the height when the container is wider than the ratio', () => {
    expect(fitBox(1600, 400, 16 / 9)).toEqual({width: 711, height: 400});
  });

  it('matches the container exactly at the same ratio', () => {
    expect(fitBox(1280, 720, 16 / 9)).toEqual({width: 1280, height: 720});
  });

  it('honours a ratio that is not 16:9', () => {
    // 4:3 문서는 4:3 상자를 받아야 도형 좌표가 어긋나지 않는다.
    expect(fitBox(1000, 1000, 4 / 3)).toEqual({width: 1000, height: 750});
  });

  it('reports nothing until the container has been measured', () => {
    expect(fitBox(0, 0, 16 / 9)).toEqual({width: 0, height: 0});
    expect(fitBox(800, 0, 16 / 9)).toEqual({width: 0, height: 0});
  });

  it('never returns a negative box', () => {
    expect(fitBox(-100, -100, 16 / 9)).toEqual({width: 0, height: 0});
  });

  it('falls back to the default ratio for a value it cannot use', () => {
    expect(fitBox(1600, 1200, 0)).toEqual(fitBox(1600, 1200, DEFAULT_ASPECT));
    expect(fitBox(1600, 1200, Number.NaN)).toEqual(fitBox(1600, 1200, DEFAULT_ASPECT));
  });

  it('rounds down so the box never overflows its container', () => {
    const box = fitBox(1000, 333, 16 / 9);
    expect(box.width).toBeLessThanOrEqual(1000);
    expect(box.height).toBeLessThanOrEqual(333);
  });
});

describe('videoAspect', () => {
  it('reads the ratio once metadata has arrived', () => {
    expect(videoAspect({videoWidth: 1920, videoHeight: 1080} as HTMLVideoElement)).toBe(
      16 / 9
    );
  });

  it('has nothing to report before metadata', () => {
    expect(videoAspect(null)).toBeNull();
    expect(videoAspect({videoWidth: 0, videoHeight: 0} as HTMLVideoElement)).toBeNull();
  });
});

describe('anchor coordinates', () => {
  const RES = {width: 1280, height: 720};

  it('turns document points into box fractions', () => {
    expect(documentToFraction({x: 640, y: 180}, RES)).toEqual({x: 0.5, y: 0.25});
  });

  it('turns a drag on the box into document units', () => {
    expect(boxDeltaToDocument({x: 64, y: -36}, {width: 640, height: 360}, RES)).toEqual(
      {
        x: 128,
        y: -72,
      }
    );
    expect(boxDeltaToDocument({x: 10, y: 10}, {width: 0, height: 0}, RES)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('locks a drag to the axis that moved more', () => {
    expect(lockAxis({x: 10, y: -3})).toEqual({x: 10, y: 0});
    expect(lockAxis({x: 2, y: -8})).toEqual({x: 0, y: -8});
  });
});
