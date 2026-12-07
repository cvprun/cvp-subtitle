import {describe, expect, it} from 'vitest';

import {parseAssDocument} from '@/lib/document';
import {
  findMatches,
  isSearchError,
  matchRanges,
  nextMatch,
  replaceAll,
} from '@/lib/search';

import type {AssCue} from '@/lib/document';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,나레이터,0000,0000,0000,,고양이가 지나간다
Dialogue: 0,0:00:04.00,0:00:06.00,Title,,0000,0000,0000,,고양이는 개가 아니다
Dialogue: 0,0:00:07.00,0:00:09.00,Default,진행자,0000,0000,0000,,개가 짖는다
`);

const CUES: AssCue[] = DOC.cues;

function matchIds(result: ReturnType<typeof findMatches>) {
  if (isSearchError(result)) throw new Error(result.message);
  return result.matches.map(match => match.cueId);
}

describe('findMatches', () => {
  it('finds every cue containing the query', () => {
    expect(matchIds(findMatches(CUES, {query: '고양이'}))).toEqual([
      CUES[0].id,
      CUES[1].id,
    ]);
  });

  it('finds nothing for an empty query', () => {
    expect(matchIds(findMatches(CUES, {query: ''}))).toEqual([]);
  });

  it('ignores case unless asked not to', () => {
    const cues = [{...CUES[0], text: 'Cat'}];
    expect(matchIds(findMatches(cues, {query: 'cat'}))).toHaveLength(1);
    expect(matchIds(findMatches(cues, {query: 'cat', matchCase: true}))).toHaveLength(
      0
    );
  });

  it('treats the query literally unless regex is on', () => {
    const cues = [{...CUES[0], text: '가.나'}];
    expect(matchIds(findMatches(cues, {query: '가.나'}))).toHaveLength(1);
    // 리터럴이면 점이 임의 문자가 아니다.
    expect(
      matchIds(findMatches([{...CUES[0], text: '가X나'}], {query: '가.나'}))
    ).toHaveLength(0);
    expect(
      matchIds(
        findMatches([{...CUES[0], text: '가X나'}], {query: '가.나', useRegex: true})
      )
    ).toHaveLength(1);
  });

  it('searches the field it was given', () => {
    expect(matchIds(findMatches(CUES, {query: '나레이터', field: 'name'}))).toEqual([
      CUES[0].id,
    ]);
    expect(matchIds(findMatches(CUES, {query: 'Title', field: 'style'}))).toEqual([
      CUES[1].id,
    ]);
  });

  it('reports a broken regex instead of throwing', () => {
    const result = findMatches(CUES, {query: '(unclosed', useRegex: true});
    expect(isSearchError(result)).toBe(true);
  });

  it('ignores a pattern that matches emptiness everywhere', () => {
    // `x*` 는 모든 줄에서 빈 문자열에 맞는다 — 전부 선택되면 쓸모가 없다.
    expect(matchIds(findMatches(CUES, {query: 'x*', useRegex: true}))).toEqual([]);
  });

  it('reports where in the line the match starts', () => {
    const result = findMatches([{...CUES[0], text: '앞 고양이'}], {query: '고양이'});
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.matches[0]).toMatchObject({start: 2, end: 5});
  });
});

describe('replaceAll', () => {
  it('rewrites every occurrence in every matching cue', () => {
    const result = replaceAll(CUES, {query: '고양이'}, '강아지');
    if (isSearchError(result)) throw new Error(result.message);

    expect(result.patches).toHaveLength(2);
    expect(result.patches[0].value).toBe('강아지가 지나간다');
    expect(result.patches[1].value).toBe('강아지는 개가 아니다');
  });

  it('leaves untouched cues out so undo gets no empty step', () => {
    const result = replaceAll(CUES, {query: '없는말'}, 'x');
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.patches).toEqual([]);
  });

  it('replaces repeated hits inside one cue', () => {
    const result = replaceAll([{...CUES[0], text: '가가가'}], {query: '가'}, '나');
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.patches[0].value).toBe('나나나');
  });

  it('does not read $& as a reference in a literal replacement', () => {
    const result = replaceAll(
      [{...CUES[0], text: '고양이'}],
      {query: '고양이'},
      '[$&]'
    );
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.patches[0].value).toBe('[$&]');
  });

  it('does honour references in regex mode', () => {
    const result = replaceAll(
      [{...CUES[0], text: '고양이'}],
      {query: '(고양이)', useRegex: true},
      '[$1]'
    );
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.patches[0].value).toBe('[고양이]');
  });

  it('names the field it rewrote', () => {
    const result = replaceAll(CUES, {query: '나레이터', field: 'name'}, '해설');
    if (isSearchError(result)) throw new Error(result.message);
    expect(result.patches[0]).toMatchObject({field: 'name', value: '해설'});
  });

  it('reports a broken regex instead of throwing', () => {
    expect(isSearchError(replaceAll(CUES, {query: '[', useRegex: true}, 'x'))).toBe(
      true
    );
  });
});

describe('nextMatch', () => {
  const matches = [
    {cueId: 'a', index: 0, start: 0, end: 1},
    {cueId: 'b', index: 4, start: 0, end: 1},
  ];

  it('walks forward past the current row', () => {
    expect(nextMatch(matches, 0)?.cueId).toBe('b');
  });

  it('wraps around at the end rather than stopping', () => {
    expect(nextMatch(matches, 9)?.cueId).toBe('a');
  });

  it('walks backward and wraps the other way', () => {
    expect(nextMatch(matches, 4, true)?.cueId).toBe('a');
    expect(nextMatch(matches, 0, true)?.cueId).toBe('b');
  });

  it('has nowhere to go with no matches', () => {
    expect(nextMatch([], 0)).toBeNull();
  });
});

describe('matchRanges', () => {
  it('finds every place in the text', () => {
    expect(matchRanges('줄 하나, 줄 둘', {query: '줄'})).toEqual([
      {start: 0, end: 1},
      {start: 6, end: 7},
    ]);
  });

  it('follows case and regex options', () => {
    expect(matchRanges('Ab ab', {query: 'ab', matchCase: true})).toEqual([
      {start: 3, end: 5},
    ]);
    expect(matchRanges('a1 b22', {query: '\\d+', useRegex: true})).toEqual([
      {start: 1, end: 2},
      {start: 4, end: 6},
    ]);
  });

  it('gives nothing for an empty query, a broken pattern or empty hits', () => {
    expect(matchRanges('abc', {query: ''})).toEqual([]);
    expect(matchRanges('abc', {query: '(', useRegex: true})).toEqual([]);
    expect(matchRanges('abc', {query: 'x*', useRegex: true})).toEqual([]);
  });
});
