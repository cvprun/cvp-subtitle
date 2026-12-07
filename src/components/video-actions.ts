/**
 * `<video>` 를 고치는 동작들. 부품은 받은 요소를 직접 고치지 않고 이 함수들을 부른다(React Compiler 는 prop · 상태를
 * 고치는 것을 막는다).
 */

import {stepFrame} from '@/lib/player';

/** 멈췄으면 재생하고, 재생 중이면 멈춘다. 재생이 막혀도(자동 재생 정책) 조용히 넘어간다. */
export function togglePlayback(video: HTMLVideoElement): void {
  if (video.paused) void video.play().catch(() => {});
  else video.pause();
}

/** 멈추고 한 프레임 앞(`1`) · 뒤(`-1`)로 간다. */
export function stepVideoFrame(
  video: HTMLVideoElement,
  frameSeconds: number,
  direction: 1 | -1
): void {
  video.pause();
  const duration =
    Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
  video.currentTime = stepFrame(video.currentTime, frameSeconds, direction, duration);
}

export function seekVideo(video: HTMLVideoElement, seconds: number): void {
  video.currentTime = seconds;
}

export function setPlaybackRate(video: HTMLVideoElement, rate: number): void {
  video.playbackRate = rate;
}

/** 음량을 정한다. 0 이면 음소거로 본다. */
export function setVolume(video: HTMLVideoElement, volume: number): void {
  video.volume = volume;
  video.muted = volume === 0;
}

/** 음소거를 켜고 끈다. 음량이 0 인 채로 켜면 들리도록 1 로 둔다. */
export function toggleMuted(video: HTMLVideoElement): void {
  const silent = video.muted || video.volume === 0;
  video.muted = !silent;
  if (!video.muted && video.volume === 0) video.volume = 1;
}
