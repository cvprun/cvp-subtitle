import {useCallback, useEffect, useRef} from 'react';

import {DEFAULT_FRAME_SECONDS, estimateFrameDuration} from '@/lib/player';

/** 모아 둘 표본 수. */
const SAMPLE_COUNT = 30;

/**
 * 동영상의 프레임 길이(초)를 어림해 돌려주는 함수. 재생하는 동안 `requestVideoFrameCallback` 이 알려 주는
 * `mediaTime` 차이를 `presentedFrames` 차이로 나눠 모은다. 지원하지 않는 브라우저이거나 아직 재생하지 않았으면
 * `DEFAULT_FRAME_SECONDS`(1/30초)다.
 */
export function useFrameDuration(video: HTMLVideoElement | null): () => number {
  const frame = useRef(DEFAULT_FRAME_SECONDS);

  useEffect(() => {
    frame.current = DEFAULT_FRAME_SECONDS;
    if (!video || typeof video.requestVideoFrameCallback !== 'function') return;
    const samples: number[] = [];
    let last: {mediaTime: number; presentedFrames: number} | null = null;
    let handle = 0;

    const onFrame: VideoFrameRequestCallback = (_now, meta) => {
      // 멈춘 동안의 콜백(탐색 등)은 간격이 아니다.
      if (last && !video.paused && meta.presentedFrames > last.presentedFrames) {
        const interval =
          (meta.mediaTime - last.mediaTime) /
          (meta.presentedFrames - last.presentedFrames);
        samples.push(interval);
        if (samples.length > SAMPLE_COUNT) samples.shift();
        frame.current = estimateFrameDuration(samples);
      }
      last = {mediaTime: meta.mediaTime, presentedFrames: meta.presentedFrames};
      handle = video.requestVideoFrameCallback(onFrame);
    };
    // 탐색하면 이어지는 간격이 끊긴다.
    const reset = () => {
      last = null;
    };

    handle = video.requestVideoFrameCallback(onFrame);
    video.addEventListener('seeking', reset);
    return () => {
      video.cancelVideoFrameCallback(handle);
      video.removeEventListener('seeking', reset);
    };
  }, [video]);

  return useCallback(() => frame.current, []);
}
