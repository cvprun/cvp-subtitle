/**
 * 큐 찾기·바꾸기.
 *
 * 정규식·대소문자 옵션이 붙는 순간 "어디까지 맞았는가"가 눈으로 확인하기 어려운
 * 계산이 된다. DOM 없이 검증할 수 있도록 매칭과 치환을 여기 모으고, 다이얼로그는
 * 화면과 선택만 다룬다.
 */

import type {AssCue} from '@/lib/document';

/** 검색 대상 필드. 이펙트는 이름만 본다(파라미터는 글자가 아니다). */
export type SearchField = 'text' | 'name' | 'style' | 'effect';

export interface SearchOptions {
  query: string;
  field?: SearchField;
  matchCase?: boolean;
  useRegex?: boolean;
}

export interface SearchMatch {
  cueId: string;
  /** 문서 순서에서의 위치. 그리드 스크롤에 쓴다. */
  index: number;
  /** 맞은 자리(첫 번째만). 미리보기 강조에 쓴다. */
  start: number;
  end: number;
}

/** 정규식이 잘못됐을 때. 호출자가 오류 문구로 보여 준다. */
export interface SearchError {
  message: string;
}

export type SearchResult = {matches: SearchMatch[]} | SearchError;

/** 결과가 오류인지. 찾기와 바꾸기가 같은 오류 모양을 쓰므로 둘 다 받는다. */
export function isSearchError<T extends object>(
  result: T | SearchError
): result is SearchError {
  return 'message' in result;
}

function fieldValue(cue: AssCue, field: SearchField): string {
  switch (field) {
    case 'name':
      return cue.name;
    case 'style':
      return cue.style;
    case 'effect':
      return cue.effect?.name ?? '';
    default:
      return cue.text;
  }
}

/** 리터럴 검색어를 정규식으로 쓸 수 있게 이스케이프한다. */
function escapeLiteral(query: string): string {
  return query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 검색어를 정규식으로. 항상 `g` 를 붙여 "모두 바꾸기"가 같은 객체를 쓸 수 있게
 * 한다(`lastIndex` 는 쓰는 쪽에서 초기화한다).
 */
function compile(options: SearchOptions): RegExp | SearchError {
  const flags = options.matchCase ? 'g' : 'gi';
  const source = options.useRegex ? options.query : escapeLiteral(options.query);
  try {
    return new RegExp(source, flags);
  } catch (error) {
    return {message: error instanceof Error ? error.message : String(error)};
  }
}

/** 검색어에 맞는 큐 목록. 빈 검색어는 "아무것도 안 맞음"이다. */
export function findMatches(cues: AssCue[], options: SearchOptions): SearchResult {
  if (options.query === '') return {matches: []};
  const pattern = compile(options);
  if ('message' in pattern) return pattern;

  const field = options.field ?? 'text';
  const matches: SearchMatch[] = [];
  cues.forEach((cue, index) => {
    pattern.lastIndex = 0;
    const found = pattern.exec(fieldValue(cue, field));
    // 빈 문자열에 맞는 정규식(`a*` 등)은 모든 줄을 "맞았다"고 해서 쓸모가 없다.
    if (found && found[0] !== '') {
      matches.push({
        cueId: cue.id,
        index,
        start: found.index,
        end: found.index + found[0].length,
      });
    }
  });
  return {matches};
}

export interface ReplacementPatch {
  cueId: string;
  field: SearchField;
  value: string;
}

/**
 * 맞은 자리를 전부 치환한 결과. 값이 그대로인 큐는 목록에 넣지 않는다 —
 * 바뀐 것이 없는데 문서를 새로 쓰면 undo 스택에 빈 스텝이 쌓인다.
 */
export function replaceAll(
  cues: AssCue[],
  options: SearchOptions,
  replacement: string
): {patches: ReplacementPatch[]} | SearchError {
  if (options.query === '') return {patches: []};
  const pattern = compile(options);
  if ('message' in pattern) return pattern;

  const field = options.field ?? 'text';
  const patches: ReplacementPatch[] = [];
  for (const cue of cues) {
    const before = fieldValue(cue, field);
    // 리터럴 검색에서 치환 참조(달러 기호 표기)가 살아나면 놀란다 — 정규식
    // 모드에서만 참조를 허용하고, 리터럴 모드는 함수로 넘겨 글자 그대로 넣는다.
    const after = options.useRegex
      ? before.replace(pattern, replacement)
      : before.replace(pattern, () => replacement);
    if (after !== before) patches.push({cueId: cue.id, field, value: after});
  }
  return {patches};
}

/**
 * 지금 위치에서 다음 매치. 끝에 닿으면 처음으로 돌아간다 — 목록의 끝에서 검색이
 * 멈추면 앞쪽에 남은 매치를 못 찾는다.
 */
export function nextMatch(
  matches: SearchMatch[],
  fromIndex: number,
  backwards = false
): SearchMatch | null {
  if (matches.length === 0) return null;
  if (backwards) {
    const before = [...matches].reverse().find(match => match.index < fromIndex);
    return before ?? matches[matches.length - 1];
  }
  return matches.find(match => match.index > fromIndex) ?? matches[0];
}

/**
 * 글 하나에서 맞은 자리를 모두. 목록이 일치한 곳을 칠할 때 쓴다(태그를 걷어 낸 글에 그대로 쓴다). 빈 검색어 ·
 * 잘못된 정규식 · 빈 문자열에 맞는 자리는 없는 것으로 본다.
 */
export function matchRanges(
  text: string,
  options: SearchOptions
): {start: number; end: number}[] {
  if (options.query === '') return [];
  const pattern = compile(options);
  if ('message' in pattern) return [];
  const ranges: {start: number; end: number}[] = [];
  pattern.lastIndex = 0;
  for (let found = pattern.exec(text); found; found = pattern.exec(text)) {
    if (found[0] === '') {
      // 빈 일치에서 멈추지 않도록 한 글자 민다.
      pattern.lastIndex += 1;
      continue;
    }
    ranges.push({start: found.index, end: found.index + found[0].length});
  }
  return ranges;
}
