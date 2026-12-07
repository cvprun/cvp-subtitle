import {describe, expect, it} from 'vitest';

import {cpsLevel, cueCps, cueCpsRounded, displayLength} from '@/lib/cps';
import {createCue, parseAssDocument} from '@/lib/document';

import type {AssCue} from '@/lib/document';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`);

function cue(patch: Partial<AssCue>): AssCue {
  return {...createCue(DOC, {start: 0, end: 1}), ...patch};
}

describe('displayLength', () => {
  it('counts only what reaches the screen', () => {
    expect(displayLength('{\\b1}열 글자다{\\b0}')).toBe(5);
  });

  it('keeps spaces and punctuation, which take reading time too', () => {
    expect(displayLength('a b, c')).toBe(6);
  });

  it('does not count the break itself', () => {
    expect(displayLength('abc\\Ndef')).toBe(6);
  });

  it('counts a hard space as a space', () => {
    expect(displayLength('a\\hb')).toBe(3);
  });
});

describe('cueCps', () => {
  it('divides visible characters by the cue duration', () => {
    expect(cueCps(cue({start: 0, end: 2, text: '열두 글자입니다'}))).toBeCloseTo(4, 5);
  });

  it('ignores override blocks in the count', () => {
    const tagged = cue({start: 0, end: 1, text: '{\\an8\\fs72}네 글자'});
    expect(cueCpsRounded(tagged)).toBe(4);
  });

  it('has no reading speed for a comment', () => {
    expect(cueCps(cue({start: 0, end: 1, text: '메모', kind: 'comment'}))).toBeNull();
  });

  it('has no reading speed for a drawing', () => {
    const drawing = cue({start: 0, end: 1, text: '{\\p1}m 0 0 l 10 0 10 10{\\p0}'});
    expect(cueCps(drawing)).toBeNull();
  });

  it('has no reading speed for an empty or zero-length cue', () => {
    expect(cueCps(cue({start: 0, end: 1, text: ''}))).toBeNull();
    expect(cueCps(cue({start: 3, end: 3, text: '글자'}))).toBeNull();
  });
});

describe('cpsLevel', () => {
  it('stays calm below the warning threshold', () => {
    expect(cpsLevel(0)).toBe('ok');
    expect(cpsLevel(14.4)).toBe('ok');
  });

  it('warns from fifteen and escalates at eighteen', () => {
    expect(cpsLevel(15)).toBe('warn');
    expect(cpsLevel(17.9)).toBe('danger');
    expect(cpsLevel(18)).toBe('danger');
  });

  it('agrees with the number the grid prints', () => {
    // 14.6 은 15 로 표시되므로 색도 경고여야 한다 — 아니면 15 인데 흰 셀이 된다.
    expect(cpsLevel(14.6)).toBe('warn');
  });

  it('treats "no value" as nothing to warn about', () => {
    expect(cpsLevel(null)).toBe('ok');
  });
});
