import {useEffect, useRef} from 'react';

import {cn} from '@/ui/cn';

import type JASSUB from 'jassub';

export interface SubtitleOverlayProps {
  /** 자막을 붙일 `<video>`. null 이면 아무것도 하지 않는다. */
  video: HTMLVideoElement | null;
  /** ASS 문서 전문. 빈 문자열/undefined 면 렌더러를 실행하지 않는다. */
  assText?: string;
  /**
   * 한글 폴백 글꼴의 주소(패키지의 `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 등). ASS 가 지정한 글꼴이 없을 때
   * 이 글꼴로 그린다. 없으면 jassub 의 기본 글꼴(한글 없음)로 그린다. 바뀌면 렌더러를 다시 만든다.
   */
  fallbackFontUrl?: string;
  className?: string;
  /** 렌더러를 실행하지 못했을 때(런타임 미지원 등). 자막 없이 재생은 계속된다. */
  onError?: (error: unknown) => void;
  /**
   * 자막이 그려지는 캔버스를 알린다(렌더러가 살아 있는 동안만, 아니면 null). host 가 이 캔버스를 다른 곳(예:
   * 헤드셋 안의 자막 보드)에 `drawImage` 로 옮겨 쓸 때 쓴다.
   *
   * JASSUB 은 이 캔버스의 제어권을 워커로 넘기므로 여기서 그림을 읽을 수는 없다.
   */
  onCanvas?: (canvas: HTMLCanvasElement | null) => void;
}

/**
 * libass 가 참조 폰트를 못 찾으면 이 이름으로 대체된다. 패키지의 폴백 글꼴(`CVP Subtitle KR`)의 family 와 같다.
 * host 가 다른 글꼴을 주어도 이 이름으로 등록한다.
 */
const FALLBACK_FONT = 'cvp subtitle kr';

/**
 * 폴백 폰트는 주소마다 한 번만 받아 캐시한다. 렌더러 인스턴스가 다시 만들어져도
 * (트랙 전환·동영상 전환) 네트워크를 다시 타지 않는다.
 */
const fontBytesPromises = new Map<string, Promise<Uint8Array>>();

function loadFallbackFont(url: string): Promise<Uint8Array> {
  let promise = fontBytesPromises.get(url);
  if (!promise) {
    promise = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`폴백 글꼴을 받지 못했다(${res.status}): ${url}`);
        return res.arrayBuffer();
      })
      .then(buf => new Uint8Array(buf))
      .catch(err => {
        // 다음 시도에서 다시 받을 수 있도록 실패는 캐시하지 않는다.
        fontBytesPromises.delete(url);
        throw err;
      });
    fontBytesPromises.set(url, promise);
  }
  return promise;
}

/**
 * `<video>` 위에 ASS 자막을 렌더하는 오버레이.
 *
 * JASSUB(libass WASM)는 `<video>` 를 직접 받아 rVFC 로 프레임 동기화하고 자체
 * ResizeObserver 로 크기를 따라가므로, 여기서는 인스턴스 수명주기(생성·트랙 교체·
 * 파기)만 관리한다. 캔버스는 `pointer-events-none` 이라 클릭이 그대로 비디오로
 * 통과한다.
 */
export default function SubtitleOverlay({
  video,
  assText,
  fallbackFontUrl,
  className,
  onError,
  onCanvas,
}: SubtitleOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<JASSUB | null>(null);
  const onErrorRef = useRef(onError);
  const onCanvasRef = useRef(onCanvas);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);
  useEffect(() => {
    onCanvasRef.current = onCanvas;
  }, [onCanvas]);

  // 인스턴스는 video · 폴백 글꼴이 바뀔 때와 글자가 생기고 없어질 때만 다시 만든다. 트랙 텍스트
  // 교체는 아래 effect 가 setTrack 으로 처리하므로 WASM 을 다시 기동하지 않는다. 글자가 비어 있다가
  // 나중에 오는 경우(편집기의 디바운스된 미리보기)도 여기서 만든다.
  const hasTrack = Boolean(assText);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!video || !canvas || !assText) {
      return;
    }

    let disposed = false;

    void (async () => {
      try {
        const [{default: JassubCtor}, fontBytes] = await Promise.all([
          import('jassub'),
          fallbackFontUrl ? loadFallbackFont(fallbackFontUrl) : null,
        ]);
        if (disposed) {
          return;
        }

        onCanvasRef.current?.(canvas);
        instanceRef.current = new JassubCtor({
          video,
          canvas,
          subContent: assText,
          // 파일이 지정한 폰트가 없을 때 libass 가 집어드는 폰트. 한글 글리프가
          // 없는 동봉 기본 폰트(Liberation Sans)를 대신한다. 주소가 없으면 기본 폰트다.
          ...(fontBytes
            ? {availableFonts: {[FALLBACK_FONT]: fontBytes}, defaultFont: FALLBACK_FONT}
            : {}),
          // 로컬 폰트 조회는 브라우저 권한 프롬프트를 표시하므로 끈다.
          queryFonts: false,
        });
      } catch (err) {
        if (!disposed) {
          onErrorRef.current?.(err);
        }
      }
    })();

    return () => {
      disposed = true;
      onCanvasRef.current?.(null);
      const instance = instanceRef.current;
      instanceRef.current = null;
      void instance?.destroy().catch(() => {});
    };
    // assText 는 의도적으로 의존성에서 제외한다 — 초기 트랙으로만 쓰이고,
    // 이후 변경은 setTrack 이 담당한다(편집기 미리보기가 매 타건마다 WASM 을
    // 다시 기동하면 안 된다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, fallbackFontUrl, hasTrack]);

  // 트랙 교체는 워커 원격 핸들에 있다(인스턴스 메서드가 아니다).
  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !assText) {
      return;
    }
    void instance.ready
      .then(() => instance.renderer.setTrack(assText))
      .catch(err => onErrorRef.current?.(err));
  }, [assText]);

  return (
    <canvas
      ref={canvasRef}
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      data-testid="subtitle-overlay"
      aria-hidden="true"
    />
  );
}
