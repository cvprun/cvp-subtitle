/**
 * 읽기 속도(CPS, characters per second).
 *
 * 자막이 눈으로 따라갈 수 있는 속도인지 판단하는 값이다. Aegisub 과 같은 기준을
 * 쓴다 — **화면에 보이는 글자만** 세고(오버라이드 블록·줄바꿈 기호는 글자가
 * 아니다) 공백과 구두점은 포함한다.
 */

import {visibleText} from '@/lib/tags';

import type {AssCue} from '@/lib/document';

/** 이 위부터 노랗게, 그 위부터 빨갛게. Aegisub 기본값(15/18)에 맞춘다. */
export const CPS_WARN = 15;
export const CPS_DANGER = 18;

export type CpsLevel = 'ok' | 'warn' | 'danger';

/** 화면에 표시되는 글자 수. 줄바꿈은 글자가 아니므로 세지 않는다. */
export function displayLength(text: string): number {
  return visibleText(text).replace(/\n/g, '').length;
}

/** 드로잉 명령(`\p1`)이 든 큐. 좌표 문자열이라 읽기 속도가 뜻을 갖지 않는다. */
function isDrawing(text: string): boolean {
  return /\{[^}]*\\p[1-9]/.test(text);
}

/**
 * 큐의 CPS. 읽기 속도를 따질 수 없는 큐는 null 이다 —
 * 주석(렌더되지 않는다), 드로잉(글자가 아니다), 길이가 0 인 큐(나눌 수 없다),
 * 글자가 없는 큐.
 */
export function cueCps(cue: AssCue): number | null {
  if (cue.kind === 'comment' || isDrawing(cue.text)) return null;
  const duration = cue.end - cue.start;
  if (duration <= 0) return null;
  const length = displayLength(cue.text);
  if (length === 0) return null;
  return length / duration;
}

/** 표시용 정수 CPS. 값이 없으면 null. */
export function cueCpsRounded(cue: AssCue): number | null {
  const cps = cueCps(cue);
  return cps === null ? null : Math.round(cps);
}

/** 경고 단계. 임계값은 반올림한 표시값 기준이라 화면의 숫자와 색이 어긋나지 않는다. */
export function cpsLevel(cps: number | null): CpsLevel {
  if (cps === null) return 'ok';
  const shown = Math.round(cps);
  if (shown >= CPS_DANGER) return 'danger';
  if (shown >= CPS_WARN) return 'warn';
  return 'ok';
}
