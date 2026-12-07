import {useCallback, useRef, useState, type KeyboardEvent} from 'react';

import PlayerBar from '@/components/PlayerBar';
import {togglePlayback} from '@/components/video-actions';

import SubtitleOverlay from '@/components/SubtitleOverlay';
import {useSubtitleI18n} from '@/i18n/useSubtitleI18n';
import {cn} from '@/ui/cn';

/** 편집기가 재생할 동영상. host 가 주소를 만든다(https · blob). */
export interface SubtitleEditorVideo {
  /** `<video>` 에 넣을 주소(https · blob). */
  src: string;
  /** 주소가 다른 출처일 때의 `crossOrigin` 값. */
  crossOrigin?: 'anonymous' | 'use-credentials';
}

/**
 * 재생 조작을 어떻게 보일지. `'bar'` 는 영상 아래의 자체 막대(자막 자리를 가리지 않는다), `'native'` 는 브라우저 기본
 * 컨트롤, `'none'` 은 아무것도 없다(편집기처럼 바깥에서 막대를 그릴 때).
 */
export type PreviewPlayerControls = 'bar' | 'native' | 'none';

export interface PreviewPlayerProps {
  video: SubtitleEditorVideo;
  /** 미리보기로 그릴 ASS 전문. 비면 자막을 그리지 않는다. */
  assText?: string;
  /** 한글 폴백 글꼴의 주소(`SubtitleOverlay` 의 같은 prop). */
  fallbackFontUrl?: string;
  /** `<video>` 요소가 생기고 사라질 때 알린다. 편집기는 이 요소로 시각을 읽고 탐색한다. */
  onVideoElement?: (element: HTMLVideoElement | null) => void;
  /** 재생 조작. 기본은 `'bar'`. */
  controls?: PreviewPlayerControls;
  className?: string;
}

/** 키보드로 앞뒤로 옮기는 폭(초). 원본 앱의 플레이어와 같다. */
const SEEK_STEP_SECONDS = 5;

/**
 * 미리보기 플레이어: `<video>` 위에 ASS 자막을 겹친다. 재생 조작은 `controls` 로 고른다(기본은 영상 아래의 자체 막대).
 *
 * 플레이어에 초점이 있을 때 Space · K 는 재생/멈춤, ← · → 는 5초씩 옮긴다(원본 앱의 플레이어와 같은 단축키). 기본
 * 컨트롤의 처리와 겹치지 않게 기본 동작을 막는다. 기본 컨트롤이 아니면 영상을 눌러 재생/멈춤한다. 브라우저가 풀지 못하는
 * 동영상이면 안내 문구를 보인다.
 */
export default function PreviewPlayer({
  video,
  assText,
  fallbackFontUrl,
  onVideoElement,
  controls = 'bar',
  className,
}: PreviewPlayerProps) {
  const {t} = useSubtitleI18n();
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  // 단축키는 요소를 직접 고친다 — 상태 값은 고치지 않는 것이라 ref 거울을 둔다.
  const elementRef = useRef<HTMLVideoElement | null>(null);
  // 실패는 주소에 묶는다. 다른 주소가 오면 안내가 저절로 사라진다.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === video.src;
  // 자체 막대의 전체 화면은 영상과 자막을 함께 담은 상자를 키운다.
  const [screenEl, setScreenEl] = useState<HTMLDivElement | null>(null);

  const attach = useCallback(
    (el: HTMLVideoElement | null) => {
      elementRef.current = el;
      setElement(el);
      onVideoElement?.(el);
    },
    [onVideoElement]
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = elementRef.current;
    if (!el || e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case ' ':
      case 'k':
        e.preventDefault();
        if (el.paused) void el.play().catch(() => {});
        else el.pause();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        el.currentTime = Math.max(0, el.currentTime - SEEK_STEP_SECONDS);
        break;
      case 'ArrowRight':
        e.preventDefault();
        el.currentTime = el.currentTime + SEEK_STEP_SECONDS;
        break;
    }
  };

  const togglePlay = () => {
    if (elementRef.current) togglePlayback(elementRef.current);
  };

  const screen = (
    <div
      ref={setScreenEl}
      className={cn(
        'relative',
        controls === 'bar' ? 'min-h-0 flex-1 bg-black' : 'h-full w-full'
      )}
    >
      <video
        ref={attach}
        src={video.src}
        crossOrigin={video.crossOrigin}
        controls={controls === 'native'}
        playsInline
        preload="metadata"
        className="h-full w-full"
        onClick={controls === 'native' ? undefined : togglePlay}
        onError={() => setFailedSrc(video.src)}
        data-testid="preview-video"
      />
      <SubtitleOverlay
        video={element}
        assText={assText}
        fallbackFontUrl={fallbackFontUrl}
      />
      {failed && (
        <p
          role="alert"
          className="absolute inset-x-0 top-0 bg-black/70 p-2 text-center text-xs text-white"
          data-testid="preview-unsupported"
        >
          {t('subtitleEditor.videoUnsupported')}
        </p>
      )}
    </div>
  );

  return (
    <div
      className={cn(
        'relative h-full w-full',
        controls === 'bar' && 'flex flex-col',
        className
      )}
      onKeyDown={onKeyDown}
      data-testid="preview-player"
      data-controls={controls}
    >
      {screen}
      {controls === 'bar' && (
        <PlayerBar
          video={element}
          fullscreenTarget={screenEl}
          className="shrink-0 border-t bg-background px-1 py-0.5"
        />
      )}
    </div>
  );
}
