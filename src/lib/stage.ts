/**
 * 미리보기 스테이지의 상자 계산.
 *
 * 비디오·자막 오버레이·도형 캔버스가 **정확히 같은 사각형**을 덮어야 화면에서
 * 찍은 좌표와 파일에 적히는 좌표가 맞는다. 폭과 높이 두 제약을 동시에 만족시키는
 * 상자는 순수 CSS 로 표현하기 어려워(`aspect-ratio` 는 `max-height` 에 양보하고
 * 비율을 잃는다) 여기서 계산해 넘긴다.
 */

/** 비율을 읽을 수 없을 때 쓰는 기본값. 대부분의 자막이 16:9 영상에 붙는다. */
export const DEFAULT_ASPECT = 16 / 9;

export interface StageBox {
  width: number;
  height: number;
}

/**
 * 컨테이너 안에 비율을 유지한 채 들어가는 가장 큰 상자.
 *
 * 컨테이너가 아직 측정되지 않았으면(0) 상자도 0 이다 — 호출자가 그때는 CSS
 * 기본값으로 그리도록 판단한다.
 */
export function fitBox(
  containerWidth: number,
  containerHeight: number,
  aspect: number = DEFAULT_ASPECT
): StageBox {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : DEFAULT_ASPECT;
  const width = Math.max(0, containerWidth);
  const height = Math.max(0, containerHeight);
  if (width === 0 || height === 0) return {width: 0, height: 0};

  // 높이에 맞췄을 때의 폭이 컨테이너를 넘으면 폭이 제약이다.
  const byHeight = height * ratio;
  if (byHeight <= width) {
    return {width: Math.floor(byHeight), height: Math.floor(height)};
  }
  return {width: Math.floor(width), height: Math.floor(width / ratio)};
}

/** 화면 비율을 읽을 수 있는 것(`HTMLVideoElement`). core 진입점이 DOM 타입에 기대지 않도록 모양만 적는다. */
export interface VideoSize {
  readonly videoWidth: number;
  readonly videoHeight: number;
}

/** 비디오 엘리먼트의 실제 화면 비율. 아직 메타데이터가 없으면 null. */
export function videoAspect(video: VideoSize | null): number | null {
  if (!video || !video.videoWidth || !video.videoHeight) return null;
  return video.videoWidth / video.videoHeight;
}
