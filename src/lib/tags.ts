/**
 * ASS 오버라이드 태그 삽입.
 *
 * 편집 박스의 툴바가 커서 자리에 `{\b1}` 같은 블록을 끼우거나 선택 영역을 여닫는
 * 태그로 감싼다. **문서를 재파싱하지 않는다** — 재파싱하면 `\c` 가 `\1c` 로
 * 정규화되어 사용자가 친 글자가 타건 도중에 바뀐다.
 *
 * DOM 없이 검증할 수 있도록 문자열·커서 계산만 여기 둔다.
 */

import {formatAssColorTag} from '@/lib/color';

export interface TextEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * `at` 바로 앞이 오버라이드 블록의 닫는 `}` 이면 그 위치.
 *
 * 있으면 새 블록을 세우는 대신 그 블록 안에 태그를 덧붙인다 — `{\b1}{\i1}` 보다
 * `{\b1\i1}` 이 Aegisub 이 내는 모양이고 읽기도 쉽다.
 */
function mergeableBlockEnd(value: string, at: number): number | null {
  if (at <= 0 || value[at - 1] !== '}') return null;
  const open = value.lastIndexOf('{', at - 1);
  if (open < 0) return null;
  // 사이에 닫는 괄호가 또 있으면 그건 이 블록이 아니다.
  if (value.slice(open + 1, at - 1).includes('}')) return null;
  return at - 1;
}

/** `at` 자리에 태그를 끼운다. 끼운 글자 수를 함께 돌려준다. */
function insertBlock(
  value: string,
  at: number,
  tag: string
): {value: string; length: number} {
  const merge = mergeableBlockEnd(value, at);
  if (merge !== null) {
    return {
      value: value.slice(0, merge) + tag + value.slice(merge),
      length: tag.length,
    };
  }
  const block = `{${tag}}`;
  return {value: value.slice(0, at) + block + value.slice(at), length: block.length};
}

/**
 * 커서 자리(선택이 있으면 그 앞)에 태그 하나를 끼운다.
 *
 * 값 태그(`\fs48`, `\c&H…&`)에는 짝이 되는 닫는 태그가 없으므로 감싸지 않고
 * 앞에만 붙인다 — Aegisub 의 동작과 같다.
 */
export function insertTag(
  value: string,
  start: number,
  end: number,
  tag: string
): TextEdit {
  const inserted = insertBlock(value, start, tag);
  return {
    value: inserted.value,
    selectionStart: start + inserted.length,
    selectionEnd: end + inserted.length,
  };
}

/**
 * 선택 영역을 여는/닫는 태그로 감싼다. 선택이 없으면 여는 태그만 끼운다 —
 * 커서 뒤로 쓰는 글자가 전부 그 태그를 받는다.
 */
export function wrapTag(
  value: string,
  start: number,
  end: number,
  open: string,
  close: string
): TextEdit {
  if (start === end) return insertTag(value, start, end, open);

  const head = insertBlock(value, start, open);
  const shifted = end + head.length;
  const tail = insertBlock(head.value, shifted, close);
  return {
    value: tail.value,
    // 감싼 글자를 그대로 고르고 있게 둔다 — 이어서 다른 태그를 얹을 수 있다.
    selectionStart: start + head.length,
    selectionEnd: shifted,
  };
}

/** 켜고 끄는 태그 4종. ASS 는 켬이 `1`, 끔이 `0` 이다. */
export type ToggleTagName = 'b' | 'i' | 'u' | 's';

export function toggleTag(
  value: string,
  start: number,
  end: number,
  name: ToggleTagName
): TextEdit {
  return wrapTag(value, start, end, `\\${name}1`, `\\${name}0`);
}

/** 색 태그. `slot` 은 1=기본 2=보조 3=외곽선 4=그림자. */
export function colorTag(hex: string, slot: 1 | 2 | 3 | 4 = 1): string {
  // 기본색만 `\c` 로 적는다 — `\1c` 와 같은 뜻이고 이쪽이 파일에서 흔하다.
  const prefix = slot === 1 ? '\\c' : `\\${slot}c`;
  return `${prefix}${formatAssColorTag(hex)}`;
}

/** 폰트 이름 태그. 빈 이름은 태그를 만들지 않는다. */
export function fontTag(name: string): string | null {
  const trimmed = name.trim();
  return trimmed ? `\\fn${trimmed}` : null;
}

/** 폰트 크기 태그. 0 이하는 태그를 만들지 않는다(libass 가 그리지 못한다). */
export function fontSizeTag(size: number): string | null {
  return Number.isFinite(size) && size > 0 ? `\\fs${Math.round(size)}` : null;
}

/**
 * 줄바꿈 기호. ASS 의 `\N` 은 언제나 줄을 바꾸고, 실제 개행 문자는 파일 형식이
 * 허용하지 않는다.
 */
export const HARD_BREAK = '\\N';

export function insertBreak(value: string, start: number, end: number): TextEdit {
  return {
    value: value.slice(0, start) + HARD_BREAK + value.slice(end),
    selectionStart: start + HARD_BREAK.length,
    selectionEnd: start + HARD_BREAK.length,
  };
}

/** 오버라이드 블록·줄바꿈을 걷어낸 "화면에 보이는 글자". */
export function visibleText(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ');
}
