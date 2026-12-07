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

// ── 글 토큰 · 태그 이름(태그를 숨긴 글 편집) ────────────────────────────────────

/** 자막 글의 조각. `start` · `end` 는 원문의 자리다. */
export interface CueTextToken {
  kind: 'text' | 'block' | 'hardBreak' | 'softBreak' | 'hardSpace';
  start: number;
  end: number;
  raw: string;
}

/**
 * 자막 글을 글 · 오버라이드 블록(`{…}`) · 줄바꿈(`\N` · `\n`) · 붙는 공백(`\h`)으로 나눈다. 닫히지 않은 `{` 는 글이다.
 * 조각을 차례로 이으면 원문이 된다.
 */
export function tokenizeCueText(text: string): CueTextToken[] {
  const tokens: CueTextToken[] = [];
  const pattern = /\{[^}]*\}|\\N|\\n|\\h/g;
  let at = 0;
  for (let found = pattern.exec(text); found; found = pattern.exec(text)) {
    if (found.index > at) {
      tokens.push({
        kind: 'text',
        start: at,
        end: found.index,
        raw: text.slice(at, found.index),
      });
    }
    const raw = found[0];
    const kind: CueTextToken['kind'] =
      raw === '\\N'
        ? 'hardBreak'
        : raw === '\\n'
          ? 'softBreak'
          : raw === '\\h'
            ? 'hardSpace'
            : 'block';
    tokens.push({kind, start: found.index, end: found.index + raw.length, raw});
    at = found.index + raw.length;
  }
  if (at < text.length) {
    tokens.push({kind: 'text', start: at, end: text.length, raw: text.slice(at)});
  }
  return tokens;
}

/** 칩에 붙이는 태그의 뜻. 모르는 태그는 `other` 이고 원문을 그대로 보인다. */
export type TagKind =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeOut'
  | 'color'
  | 'alpha'
  | 'font'
  | 'fontSize'
  | 'position'
  | 'move'
  | 'fade'
  | 'alignment'
  | 'border'
  | 'shadow'
  | 'blur'
  | 'rotate'
  | 'scale'
  | 'spacing'
  | 'karaoke'
  | 'transform'
  | 'clip'
  | 'drawing'
  | 'origin'
  | 'reset'
  | 'other';

/** 블록 안의 태그 하나. */
export interface TagInfo {
  kind: TagKind;
  /** 태그 이름(`b` · `pos` · `1c` 등). */
  name: string;
  /** 이름 뒤의 값(`1` · `(24,300)` · `&H00FFFF&`). */
  value: string;
  /** 원문(`\b1`). */
  raw: string;
  /** 켜고 끄는 태그의 끔(`\b0`). */
  off?: boolean;
  /** 색 태그의 칸(1=기본 2=보조 3=외곽선 4=그림자)과 CSS 색. */
  slot?: 1 | 2 | 3 | 4;
  color?: string;
}

/** 알려진 태그 이름. 긴 것부터 맞춘다(`fscx` 가 `fs` 보다 먼저). */
const TAG_NAMES = [
  'xshad',
  'yshad',
  'xbord',
  'ybord',
  'alpha',
  'iclip',
  'clip',
  'fscx',
  'fscy',
  'blur',
  'bord',
  'shad',
  'fade',
  'move',
  'pos',
  'org',
  'fad',
  'fax',
  'fay',
  'frx',
  'fry',
  'frz',
  'fsp',
  'pbo',
  '1c',
  '2c',
  '3c',
  '4c',
  '1a',
  '2a',
  '3a',
  '4a',
  'an',
  'be',
  'fe',
  'fn',
  'fr',
  'fs',
  'kf',
  'ko',
  'K',
  'k',
  'a',
  'b',
  'c',
  'i',
  'p',
  'q',
  'r',
  's',
  't',
  'u',
];

const KIND_BY_NAME: Record<string, TagKind> = {
  b: 'bold',
  i: 'italic',
  u: 'underline',
  s: 'strikeOut',
  c: 'color',
  '1c': 'color',
  '2c': 'color',
  '3c': 'color',
  '4c': 'color',
  alpha: 'alpha',
  '1a': 'alpha',
  '2a': 'alpha',
  '3a': 'alpha',
  '4a': 'alpha',
  fn: 'font',
  fs: 'fontSize',
  pos: 'position',
  move: 'move',
  fad: 'fade',
  fade: 'fade',
  an: 'alignment',
  a: 'alignment',
  bord: 'border',
  xbord: 'border',
  ybord: 'border',
  shad: 'shadow',
  xshad: 'shadow',
  yshad: 'shadow',
  blur: 'blur',
  be: 'blur',
  fr: 'rotate',
  frx: 'rotate',
  fry: 'rotate',
  frz: 'rotate',
  fax: 'rotate',
  fay: 'rotate',
  fscx: 'scale',
  fscy: 'scale',
  fsp: 'spacing',
  k: 'karaoke',
  K: 'karaoke',
  kf: 'karaoke',
  ko: 'karaoke',
  t: 'transform',
  clip: 'clip',
  iclip: 'clip',
  p: 'drawing',
  pbo: 'drawing',
  org: 'origin',
  r: 'reset',
};

const TOGGLE_KINDS = new Set<TagKind>(['bold', 'italic', 'underline', 'strikeOut']);

/** `&HBBGGRR&` 를 `#rrggbb` 로. 읽지 못하면 undefined. */
function cssFromAssColor(value: string): string | undefined {
  const found = /&H([0-9a-f]{1,8})&?/i.exec(value);
  if (!found) return undefined;
  const bgr = found[1].padStart(6, '0').slice(-6);
  return `#${bgr.slice(4, 6)}${bgr.slice(2, 4)}${bgr.slice(0, 2)}`.toLowerCase();
}

/** 이름을 읽는다. 알려진 이름 가운데 가장 긴 것, 없으면 영문자 묶음. */
function readTagName(body: string, at: number): string {
  for (const name of TAG_NAMES) {
    if (body.startsWith(name, at)) return name;
  }
  return /^[A-Za-z0-9]*/.exec(body.slice(at))?.[0] ?? '';
}

/**
 * 오버라이드 블록(`{\b1\pos(24,300)}`) 안의 태그들. 괄호 안(`\t(\fs30)` · `\clip(…)`)은 그 태그의 값이다. 태그가 없는
 * 블록(주석)은 빈 배열이다.
 */
export function parseTagBlock(block: string): TagInfo[] {
  const body = block.replace(/^\{/, '').replace(/\}$/, '');
  const tags: TagInfo[] = [];
  let at = body.indexOf('\\');
  while (at >= 0 && at < body.length) {
    const start = at;
    at += 1;
    const name = readTagName(body, at);
    at += name.length;
    let end = at;
    if (body[end] === '(') {
      let depth = 0;
      for (; end < body.length; end++) {
        if (body[end] === '(') depth++;
        else if (body[end] === ')' && --depth === 0) {
          end++;
          break;
        }
      }
    } else {
      while (end < body.length && body[end] !== '\\') end++;
    }
    const value = body.slice(at, end).trim();
    const kind = KIND_BY_NAME[name] ?? 'other';
    const info: TagInfo = {kind, name, value, raw: body.slice(start, end)};
    if (TOGGLE_KINDS.has(kind)) info.off = value === '0';
    if (kind === 'color') {
      info.slot = name === 'c' ? 1 : (Number(name[0]) as 1 | 2 | 3 | 4);
      info.color = cssFromAssColor(value);
    }
    tags.push(info);
    at = body.indexOf('\\', end);
  }
  return tags;
}

/**
 * 칩 편집기의 글: 원문에서 `\N` 만 실제 줄바꿈으로 바꾼다. ASS 의 글에는 개행이 없으므로 오가도 값이 같다
 * (`fromEditorText(toEditorText(t)) === t`).
 */
export function toEditorText(text: string): string {
  return text.replace(/\\N/g, '\n');
}

/** 칩 편집기의 글을 원문으로. 붙여 넣은 개행도 `\N` 이 된다. */
export function fromEditorText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\n/g, '\\N');
}

/** 원문의 자리를 칩 편집기 글의 자리로. `\N` 의 두 글자 사이는 그 앞으로 본다. */
export function editorOffset(text: string, offset: number): number {
  let shift = 0;
  for (
    let at = text.indexOf('\\N');
    at >= 0 && at < offset;
    at = text.indexOf('\\N', at + 2)
  ) {
    shift += offset > at + 1 ? 1 : offset - at;
  }
  return offset - shift;
}

/** 칩 편집기 글의 자리를 원문의 자리로. */
export function rawOffset(editorText: string, offset: number): number {
  let shift = 0;
  for (
    let at = editorText.indexOf('\n');
    at >= 0 && at < offset;
    at = editorText.indexOf('\n', at + 1)
  ) {
    shift += 1;
  }
  return offset + shift;
}
