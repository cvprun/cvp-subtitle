/**
 * 재생 막대의 계산: 앞 · 뒤 자막 찾기, 프레임 길이 어림, 한 프레임 옮기기. DOM 을 쓰지 않는다.
 */

/** 프레임 길이를 모를 때 쓰는 값(30fps). */
export const DEFAULT_FRAME_SECONDS = 1 / 30;

/** 재생 속도 메뉴의 값. */
export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/**
 * "이전 자막" 이 지금 줄을 건너뛰는 여유(초). 줄이 막 시작한 자리에서 누르면 그 줄이 아니라 앞 줄로 간다 — 동영상
 * 플레이어의 "이전 장" 과 같다.
 */
export const PREVIOUS_SLACK_SECONDS = 0.25;

interface Timed {
  start: number;
}

/** 재생 위치 앞에서 시작하는 줄 가운데 가장 늦은 것. 없으면 null. */
export function previousCue<T extends Timed>(
  cues: readonly T[],
  time: number,
  slack = PREVIOUS_SLACK_SECONDS
): T | null {
  let best: T | null = null;
  for (const cue of cues) {
    if (cue.start < time - slack && (!best || cue.start > best.start)) best = cue;
  }
  return best;
}

/** 재생 위치 뒤에서 시작하는 줄 가운데 가장 이른 것. 없으면 null. */
export function nextCue<T extends Timed>(cues: readonly T[], time: number): T | null {
  let best: T | null = null;
  for (const cue of cues) {
    if (cue.start > time + 1e-3 && (!best || cue.start < best.start)) best = cue;
  }
  return best;
}

/**
 * 프레임 사이 간격(초)의 표본들로 프레임 길이를 어림한다. 탐색 · 끊김이 섞여도 흔들리지 않게 가운데 값을 쓴다. 표본이
 * 없으면 `DEFAULT_FRAME_SECONDS`.
 */
export function estimateFrameDuration(samples: readonly number[]): number {
  const valid = samples.filter(value => value > 0 && value < 0.5).sort((a, b) => a - b);
  if (valid.length === 0) return DEFAULT_FRAME_SECONDS;
  const middle = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[middle] : (valid[middle - 1] + valid[middle]) / 2;
}

/**
 * 한 프레임 앞(`1`) · 뒤(`-1`)의 시각. 지금 프레임의 번호를 반올림해 구하고 그 다음 · 앞 프레임의 시작으로 간다. 0 아래 ·
 * `duration` 위로 가지 않는다.
 */
export function stepFrame(
  time: number,
  frameSeconds: number,
  direction: 1 | -1,
  duration = Number.POSITIVE_INFINITY
): number {
  const frame = frameSeconds > 0 ? frameSeconds : DEFAULT_FRAME_SECONDS;
  const index = Math.round(time / frame) + direction;
  const next = Math.round(index * frame * 1e6) / 1e6;
  return Math.min(Math.max(0, next), duration);
}
