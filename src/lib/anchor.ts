/**
 * 자막 한 줄의 기준점: 미리보기의 손잡이가 놓이는 자리이고, 끌어 놓으면 `\pos` 가 된다. DOM 을 쓰지 않는다.
 */

import type {AssCue, AssStyle} from '@/lib/document';
import {anchorPosition, readLineTags} from '@/lib/tags';

export interface CueAnchor {
  /** 문서 좌표(PlayRes). */
  x: number;
  y: number;
  /** 정렬 1–9(줄의 `\an`, 없으면 스타일). */
  alignment: number;
  /** 자리가 이 줄의 `\pos` 에서 왔는가. */
  positioned: boolean;
  /** `\move` 로 움직이는 줄 — 손잡이로 옮기지 않는다. */
  moving: boolean;
}

function styleNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * 줄의 기준점. `\pos` 가 있으면 그 값이고, 없으면 정렬(줄의 `\an`, 없으면 스타일)과 여백(줄의 여백, 0 이면 스타일) ·
 * 문서 해상도로 구한다. `\move` 가 있으면 그 시작점이다.
 */
export function cueAnchor(
  cue: Pick<AssCue, 'text' | 'marginL' | 'marginR' | 'marginV'>,
  style: AssStyle | undefined,
  playRes: {width: number; height: number}
): CueAnchor {
  const tags = readLineTags(cue.text);
  const alignment = tags.alignment ?? styleNumber(style?.Alignment, 2);
  if (tags.position) {
    return {...tags.position, alignment, positioned: true, moving: false};
  }
  if (tags.move) {
    const start = moveStart(cue.text);
    if (start) return {...start, alignment, positioned: true, moving: true};
  }
  const point = anchorPosition(alignment, playRes, {
    left: cue.marginL || styleNumber(style?.MarginL, 0),
    right: cue.marginR || styleNumber(style?.MarginR, 0),
    vertical: cue.marginV || styleNumber(style?.MarginV, 0),
  });
  return {...point, alignment, positioned: false, moving: tags.move};
}

/** 처음 `\move(x1,y1,…)` 의 시작점. */
function moveStart(text: string): {x: number; y: number} | null {
  const found = /\\move\(\s*([-\d.]+)\s*,\s*([-\d.]+)/.exec(text);
  if (!found) return null;
  const x = Number(found[1]);
  const y = Number(found[2]);
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
}

/** `time`(초)에 화면에 보이는 줄. 주석은 빼고, 끝 시각은 들지 않는다. */
export function cuesAt<T extends Pick<AssCue, 'start' | 'end' | 'kind'>>(
  cues: readonly T[],
  time: number
): T[] {
  return cues.filter(
    cue => cue.kind !== 'comment' && cue.start <= time && time < cue.end
  );
}
