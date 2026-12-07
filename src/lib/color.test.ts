import {describe, expect, it} from 'vitest';

import {formatAssColor, formatAssColorTag, parseAssColor} from '@/lib/color';

describe('parseAssColor', () => {
  it('reads the BGR byte order', () => {
    // &H00 BB GG RR → blue 0x12, green 0x34, red 0x56
    expect(parseAssColor('&H00123456')).toEqual({hex: '#563412', opacity: 1});
  });

  it('treats AA as transparency, not opacity', () => {
    expect(parseAssColor('&H00FFFFFF').opacity).toBe(1);
    expect(parseAssColor('&HFFFFFFFF').opacity).toBe(0);
    expect(parseAssColor('&H80FFFFFF').opacity).toBeCloseTo(0.498, 3);
  });

  it('accepts the 6-digit form used in override tags as opaque', () => {
    expect(parseAssColor('&H00FF00&')).toEqual({hex: '#00ff00', opacity: 1});
  });

  it('tolerates missing prefixes and stray case', () => {
    expect(parseAssColor('h00ff0000')).toEqual({hex: '#0000ff', opacity: 1});
  });

  it('falls back to opaque white on junk', () => {
    expect(parseAssColor('')).toEqual({hex: '#ffffff', opacity: 1});
    expect(parseAssColor('not a color')).toEqual({hex: '#ffffff', opacity: 1});
    expect(parseAssColor(null)).toEqual({hex: '#ffffff', opacity: 1});
  });
});

describe('formatAssColor', () => {
  it('writes AABBGGRR with alpha inverted', () => {
    expect(formatAssColor({hex: '#563412', opacity: 1})).toBe('&H00123456');
    expect(formatAssColor({hex: '#ffffff', opacity: 0})).toBe('&HFFFFFFFF');
  });

  it('expands a shorthand hex', () => {
    expect(formatAssColor({hex: '#f00', opacity: 1})).toBe('&H000000FF');
  });

  it('round-trips every channel', () => {
    for (const value of ['&H00123456', '&H80ABCDEF', '&HFF000000']) {
      expect(formatAssColor(parseAssColor(value))).toBe(value.toUpperCase());
    }
  });
});

describe('formatAssColorTag', () => {
  it('emits the 6-digit override form', () => {
    expect(formatAssColorTag('#ff8800')).toBe('&H0088FF&');
  });
});
