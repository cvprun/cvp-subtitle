import {describe, expect, it} from 'vitest';

import {ROW_HEIGHT, rowTop, rowWindow, scrollTopForRow} from '@/lib/grid';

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

describe('rowWindow with one taller row', () => {
  const expanded = {index: 10, height: 300};

  it('keeps the padded height equal to the list with the taller row', () => {
    const full = 1000 * ROW_HEIGHT + (300 - ROW_HEIGHT);
    for (const scrollTop of [0, 9 * ROW_HEIGHT, 5000, 40000]) {
      const window = rowWindow(1000, scrollTop, 600, {expanded});
      let drawn = 0;
      for (let i = window.start; i < window.end; i += 1) {
        drawn += i === expanded.index ? expanded.height : ROW_HEIGHT;
      }
      expect(window.paddingTop + drawn + window.paddingBottom).toBe(full);
    }
  });

  it('pushes the rows after the taller row down', () => {
    expect(rowTop(11, 1000, {expanded})).toBe(10 * ROW_HEIGHT + 300);
    expect(rowTop(10, 1000, {expanded})).toBe(10 * ROW_HEIGHT);
    // 스크롤이 펼친 행 한가운데면 그 행부터 그린다.
    const window = rowWindow(1000, 10 * ROW_HEIGHT + 150, 100, {
      expanded,
      overscan: 0,
    });
    expect(window.start).toBe(10);
    expect(window.end).toBe(11);
  });

  it('ignores a taller row outside the list', () => {
    expect(rowWindow(1000, 0, 600, {expanded: {index: 5000, height: 300}})).toEqual(
      rowWindow(1000, 0, 600)
    );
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

  it('accounts for the taller row above', () => {
    const expanded = {index: 0, height: 300};
    // 20번째 행의 아랫변은 300 + 20 * ROW_HEIGHT 다.
    expect(scrollTopForRow(20, 0, 10 * ROW_HEIGHT, {expanded, total: 100})).toBe(
      300 + 20 * ROW_HEIGHT - 10 * ROW_HEIGHT
    );
  });

  it('aligns a row taller than the viewport to its top', () => {
    const expanded = {index: 3, height: 900};
    expect(scrollTopForRow(3, 0, 400, {expanded, total: 100})).toBe(3 * ROW_HEIGHT);
  });
});
