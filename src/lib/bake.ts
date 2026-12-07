/**
 * 도형 트랙 → ASS Dialogue 베이킹.
 *
 * 키프레임 구간을 `stepMs` 간격으로 잘라 각 스텝의 보간 결과를 `\p1` 드로잉
 * Dialogue 한 줄로 만든다. 산출물에는 Effect 필드에 `cvp-shape:{trackId}` 마커를
 * 남겨, 재베이킹 때 **자기가 만든 줄만** 골라 교체한다 — 사용자가 손으로 쓴
 * 드로잉 줄은 건드리지 않는다.
 *
 * 좌표는 문서의 PlayRes 기준이고, 앵커는 `\an7\pos(bbox 좌상단)` 이다.
 */

import {formatAssColorTag} from '@/lib/color';
import {sortCues, type AssCue, type AssDocument} from '@/lib/document';
import {
  interpolateShape,
  shapeToDrawing,
  trackSpan,
  type ShapePoint,
  type ShapeTrack,
} from '@/lib/shapes';

export const SHAPE_EFFECT_PREFIX = 'cvp-shape:';

/** 베이킹 산출물인가(= 편집 UI 에서 감출 줄인가). */
export function isBakedCue(cue: AssCue): boolean {
  return (cue.effect?.name ?? '').startsWith(SHAPE_EFFECT_PREFIX);
}

export function bakedTrackId(cue: AssCue): string | null {
  const name = cue.effect?.name ?? '';
  return name.startsWith(SHAPE_EFFECT_PREFIX)
    ? name.slice(SHAPE_EFFECT_PREFIX.length)
    : null;
}

/** 베이킹 줄을 걷어낸 나머지(= 사람이 쓴 자막). */
export function stripBakedCues(cues: AssCue[]): AssCue[] {
  return cues.filter(cue => !isBakedCue(cue));
}

function alphaTag(opacity: number): string {
  const alpha = Math.max(0, Math.min(255, Math.round((1 - opacity) * 255)));
  return `&H${alpha.toString(16).padStart(2, '0').toUpperCase()}&`;
}

function samePoints(a: ShapePoint[] | null, b: ShapePoint[] | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.length !== b.length) return false;
  return a.every(
    (point, index) =>
      Math.abs(point.x - b[index].x) < 0.5 && Math.abs(point.y - b[index].y) < 0.5
  );
}

let bakeSeq = 0;

function bakedCue(
  track: ShapeTrack,
  points: ShapePoint[],
  start: number,
  end: number,
  styleName: string
): AssCue | null {
  const drawing = shapeToDrawing(track.kind, points, track.strokeWidth);
  if (!drawing) return null;

  bakeSeq += 1;
  const override =
    `{\\an7\\pos(${drawing.origin.x},${drawing.origin.y})` +
    `\\bord0\\shad0` +
    `\\1c${formatAssColorTag(track.color)}\\1a${alphaTag(track.opacity)}` +
    `\\p1}`;

  return {
    id: `baked_${bakeSeq}`,
    kind: 'dialogue',
    layer: track.layer,
    start,
    end,
    style: styleName,
    name: '',
    marginL: 0,
    marginR: 0,
    marginV: 0,
    effect: {name: `${SHAPE_EFFECT_PREFIX}${track.id}`},
    text: `${override}${drawing.commands}{\\p0}`,
  };
}

/**
 * 트랙 하나를 Dialogue 목록으로. 보간 결과가 이전 스텝과 같으면 줄을 새로 만들지
 * 않고 앞 줄의 끝을 늘린다 — 정지한 도형이 100ms 마다 한 줄씩 쌓이지 않도록.
 */
export function bakeShapeTrack(track: ShapeTrack, styleName: string): AssCue[] {
  const span = trackSpan(track);
  if (!span) return [];

  const step = Math.max(track.stepMs, 10) / 1000;
  const out: AssCue[] = [];
  let pendingPoints: ShapePoint[] | null = null;
  let pendingStart = span.start;

  const flush = (end: number) => {
    if (!pendingPoints) return;
    const cue = bakedCue(track, pendingPoints, pendingStart, end, styleName);
    if (cue) out.push(cue);
    pendingPoints = null;
  };

  // 한 스텝짜리 트랙(키프레임 1개)도 최소 한 줄은 나오도록 end 를 포함해 순회한다.
  const total = Math.max(1, Math.ceil((span.end - span.start) / step));
  for (let i = 0; i < total; i++) {
    const time = span.start + i * step;
    const points = interpolateShape(track, time);
    if (!points) continue;

    if (pendingPoints && samePoints(pendingPoints, points)) {
      continue;
    }
    flush(time);
    pendingPoints = points;
    pendingStart = time;
  }

  flush(span.end === span.start ? span.start + step : span.end);
  return out;
}

/** 여러 트랙을 한 번에. 트랙 순서대로 이어 붙인다. */
export function bakeShapeTracks(tracks: ShapeTrack[], styleName: string): AssCue[] {
  return tracks.flatMap(track => bakeShapeTrack(track, styleName));
}

/**
 * 문서에서 기존 베이킹 줄을 전부 걷어내고 현재 트랙으로 다시 채운다.
 * 사람이 쓴 자막 줄은 그대로 남는다.
 */
export function rebakeDocument(doc: AssDocument, tracks: ShapeTrack[]): AssDocument {
  const styleName = doc.styles[0]?.Name ?? 'Default';
  return {
    ...doc,
    cues: sortCues([
      ...stripBakedCues(doc.cues),
      ...bakeShapeTracks(tracks, styleName),
    ]),
  };
}

export interface ShapeSidecar {
  version: 1;
  tracks: ShapeTrack[];
}

export function toSidecar(tracks: ShapeTrack[]): ShapeSidecar | null {
  return tracks.length > 0 ? {version: 1, tracks} : null;
}

/** 사이드카 JSON 을 읽는다. 모양이 어긋나면 빈 배열(도형 없음)로 떨어진다. */
export function fromSidecar(value: unknown): ShapeTrack[] {
  if (!value || typeof value !== 'object') return [];
  const tracks = (value as Partial<ShapeSidecar>).tracks;
  if (!Array.isArray(tracks)) return [];
  return tracks.filter(
    (track): track is ShapeTrack =>
      typeof track === 'object' &&
      track !== null &&
      typeof (track as ShapeTrack).id === 'string' &&
      Array.isArray((track as ShapeTrack).keyframes)
  );
}
