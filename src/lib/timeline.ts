/**
 * 자막 타임라인의 좌표·드래그 계산.
 *
 * DOM 과 무관한 순수 함수만 둔다 — 드래그 수식은 눈으로 확인하기 어려운 부분이라
 * 단위 테스트로 고정하고, 컴포넌트는 이벤트 배선만 담당한다.
 */

import type {AssCue} from '@/lib/document';
import type {ShapeTrack} from '@/lib/shapes';

/** 큐가 가질 수 있는 최소 길이(초). 0 길이 큐는 libass 가 그리지 않는다. */
export const MIN_CUE_SECONDS = 0.1;

/** 눈금 하나가 최소한 이만큼은 떨어져 있어야 라벨이 겹치지 않는다. */
const MIN_TICK_PX = 64;

const TICK_STEPS = [
  0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600,
];

export function timeToX(seconds: number, pxPerSecond: number): number {
  return seconds * pxPerSecond;
}

export function xToTime(x: number, pxPerSecond: number): number {
  return pxPerSecond > 0 ? x / pxPerSecond : 0;
}

/** 현재 배율에서 라벨이 겹치지 않는 가장 촘촘한 눈금 간격(초). */
export function tickStep(pxPerSecond: number): number {
  for (const step of TICK_STEPS) {
    if (step * pxPerSecond >= MIN_TICK_PX) {
      return step;
    }
  }
  return TICK_STEPS[TICK_STEPS.length - 1];
}

/** `[0, duration]` 구간의 눈금 시각 목록. */
export function tickTimes(durationSeconds: number, pxPerSecond: number): number[] {
  const step = tickStep(pxPerSecond);
  const out: number[] = [];
  for (let t = 0; t <= durationSeconds + 1e-9; t += step) {
    // 부동소수 누적 오차가 라벨에 드러나지 않도록 매 눈금을 반올림한다.
    out.push(Number((Math.round(t / step) * step).toFixed(3)));
  }
  return out;
}

/**
 * 겹치지 않는 큐끼리 같은 줄에 모은다(레인 패킹). ASS 는 동시 표시가 정상이라
 * 겹침을 막지 않고, 겹치는 것끼리만 아래 줄로 민다.
 */
export function assignLanes(cues: AssCue[]): Map<string, number> {
  const lanes: number[] = []; // 레인별 마지막 종료 시각
  const result = new Map<string, number>();

  for (const cue of [...cues].sort((a, b) => a.start - b.start || a.end - b.end)) {
    let lane = lanes.findIndex(end => end <= cue.start);
    if (lane === -1) {
      lane = lanes.length;
    }
    lanes[lane] = cue.end;
    result.set(cue.id, lane);
  }

  return result;
}

/** 레인 패킹 결과에 필요한 줄 수(최소 1). */
export function laneCount(lanes: Map<string, number>): number {
  let max = 0;
  for (const lane of lanes.values()) {
    max = Math.max(max, lane + 1);
  }
  return Math.max(1, max);
}

/**
 * 후보 시각 중 허용 오차 안에서 가장 가까운 값으로 붙인다. 없으면 원래 값 그대로.
 * 스냅 대상은 이웃 큐의 경계와 플레이헤드다.
 */
export function snapSeconds(
  value: number,
  candidates: number[],
  toleranceSeconds: number
): number {
  let best = value;
  let bestDistance = toleranceSeconds;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - value);
    if (distance <= bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

export type DragMode = 'move' | 'resize-start' | 'resize-end';

export interface DragResult {
  start: number;
  end: number;
}

export interface ComputeDragOptions {
  /** 스냅 후보(이웃 경계·플레이헤드). 비우면 스냅하지 않는다. */
  snapTargets?: number[];
  /** 픽셀 기준 스냅 허용치를 초로 환산한 값. */
  snapTolerance?: number;
  /** 소재 클립보다 뒤로 못 가게 하는 상한(보통 비디오 길이). */
  maxSeconds?: number;
}

/**
 * 드래그 결과 시간을 계산한다. 이동은 길이를 유지하고, 리사이즈는 최소 길이를
 * 지킨다. 시작은 0 아래로 내려가지 않는다.
 */
export function computeDrag(
  mode: DragMode,
  cue: Pick<AssCue, 'start' | 'end'>,
  deltaSeconds: number,
  opts: ComputeDragOptions = {}
): DragResult {
  const {snapTargets = [], snapTolerance = 0, maxSeconds} = opts;
  const snap = (value: number) =>
    snapTargets.length > 0 ? snapSeconds(value, snapTargets, snapTolerance) : value;
  const length = cue.end - cue.start;

  if (mode === 'move') {
    let start = snap(cue.start + deltaSeconds);
    // 앞뒤 경계에 부딪히면 길이를 줄이지 않고 통째로 멈춘다.
    start = Math.max(0, start);
    if (maxSeconds !== undefined) {
      start = Math.min(start, Math.max(0, maxSeconds - length));
    }
    return {start, end: start + length};
  }

  if (mode === 'resize-start') {
    const limit = cue.end - MIN_CUE_SECONDS;
    const start = Math.min(Math.max(0, snap(cue.start + deltaSeconds)), limit);
    return {start, end: cue.end};
  }

  const floor = cue.start + MIN_CUE_SECONDS;
  let end = Math.max(snap(cue.end + deltaSeconds), floor);
  if (maxSeconds !== undefined) {
    end = Math.min(end, Math.max(floor, maxSeconds));
  }
  return {start: cue.start, end};
}

/** 드래그 대상 자신을 뺀 나머지 큐의 경계 + 플레이헤드. */
export function snapTargetsFor(
  cues: AssCue[],
  excludeId: string,
  playhead?: number
): number[] {
  const targets: number[] = [];
  for (const cue of cues) {
    if (cue.id === excludeId) continue;
    targets.push(cue.start, cue.end);
  }
  if (playhead !== undefined) {
    targets.push(playhead);
  }
  return targets;
}

// ── 도형 레인 끌기 ──────────────────────────────────────────────────────────────

/** 이만큼(px) 움직이기 전의 끌기는 누르기(선택)로 본다. */
export const DRAG_THRESHOLD_PX = 3;

/** 도형 끌기의 붙임 후보: 자막의 시작과 끝 · 재생 위치 · 다른 키프레임. */
export function shapeSnapTargets(
  cues: Pick<AssCue, 'start' | 'end'>[],
  tracks: ShapeTrack[],
  exclude: {trackId: string; time?: number},
  playhead?: number
): number[] {
  const targets: number[] = [];
  for (const cue of cues) targets.push(cue.start, cue.end);
  for (const track of tracks) {
    // 트랙을 통째로 끌면 그 트랙의 키프레임은 함께 움직이므로 후보가 아니다.
    if (track.id === exclude.trackId && exclude.time === undefined) continue;
    for (const frame of track.keyframes) {
      if (
        track.id === exclude.trackId &&
        exclude.time !== undefined &&
        Math.abs(frame.time - exclude.time) <= 1e-6
      ) {
        continue;
      }
      targets.push(frame.time);
    }
  }
  if (playhead !== undefined) targets.push(playhead);
  return targets;
}

/** 키프레임 하나를 끈 결과 시각. 붙인 뒤 `min` · `max`(이웃 키프레임) 안에 둔다. */
export function computeKeyframeDrag(
  time: number,
  deltaSeconds: number,
  opts: {
    snapTargets?: number[];
    snapTolerance?: number;
    min?: number;
    max?: number;
  } = {}
): number {
  const {snapTargets = [], snapTolerance = 0, min = 0, max = Infinity} = opts;
  const moved = snapSeconds(time + deltaSeconds, snapTargets, snapTolerance);
  return Math.min(max, Math.max(min, moved));
}

/**
 * 트랙을 통째로 끈 결과 이동량(초). 시작이나 끝 가운데 붙임 후보에 더 가까운 쪽을 붙이고, 시작이 0초 아래로 가지
 * 않게 한다.
 */
export function computeTrackShift(
  span: {start: number; end: number},
  deltaSeconds: number,
  opts: {snapTargets?: number[]; snapTolerance?: number} = {}
): number {
  const {snapTargets = [], snapTolerance = 0} = opts;
  let delta = deltaSeconds;
  const start = span.start + deltaSeconds;
  const end = span.end + deltaSeconds;
  const snappedStart = snapSeconds(start, snapTargets, snapTolerance);
  const snappedEnd = snapSeconds(end, snapTargets, snapTolerance);
  const byStart = snappedStart - start;
  const byEnd = snappedEnd - end;
  if (byStart !== 0 || byEnd !== 0) {
    if (byStart === 0) delta += byEnd;
    else if (byEnd === 0) delta += byStart;
    else delta += Math.abs(byStart) <= Math.abs(byEnd) ? byStart : byEnd;
  }
  return Math.max(delta, -span.start);
}
