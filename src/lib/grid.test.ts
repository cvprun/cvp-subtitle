import {describe, expect, it} from 'vitest';

import {ROW_HEIGHT, rowWindow, scrollTopForRow} from '@/lib/grid';

describe('rowWindow', () => {
  it('draws every row while the document is small', () => {
    const window = rowWindow(50, 0, 400);
    expect(window).toEqual({start: 0, end: 50, paddingTop: 0, paddingBottom: 0});
  });

  it('windows a long document around the scroll position', () => {
    const window = rowWindow(1000, 100 * ROW_HEIGHT, 10 * ROW_HEIGHT, {overscan: 2});
    expect(window.start).toBe(98);
    expect(window.end).toBe(112);
    expect(window.paddingTop).toBe(98 * ROW_HEIGHT);
    expect(window.paddingBottom).toBe((1000 - 112) * ROW_HEIGHT);
  });

  it('keeps the padded height equal to the full list', () => {
    const window = rowWindow(1000, 5000, 600);
    const drawn = (window.end - window.start) * ROW_HEIGHT;
    expect(window.paddingTop + drawn + window.paddingBottom).toBe(1000 * ROW_HEIGHT);
  });

  it('never scrolls past either end', () => {
    expect(rowWindow(1000, -200, 400).start).toBe(0);
    const bottom = rowWindow(1000, 1000 * ROW_HEIGHT, 400);
    expect(bottom.end).toBe(1000);
    expect(bottom.paddingBottom).toBe(0);
  });
});

describe('scrollTopForRow', () => {
  it('leaves a visible row alone', () => {
    expect(scrollTopForRow(5, 0, 20 * ROW_HEIGHT)).toBeNull();
  });

  it('pulls a row above the viewport down to the top edge', () => {
    expect(scrollTopForRow(2, 10 * ROW_HEIGHT, 20 * ROW_HEIGHT)).toBe(2 * ROW_HEIGHT);
  });

  it('pulls a row below the viewport up to the bottom edge', () => {
    expect(scrollTopForRow(30, 0, 10 * ROW_HEIGHT)).toBe(
      31 * ROW_HEIGHT - 10 * ROW_HEIGHT
    );
  });
});
