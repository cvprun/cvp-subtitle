import {useCallback, useEffect, useState, type ReactNode} from 'react';

import {DEFAULT_ASPECT, fitBox} from '@/lib/stage';
import {cn} from '@/ui/cn';

export interface VideoStageProps {
  /** 상자의 가로:세로 비. 비디오 메타데이터가 오기 전에는 문서 좌표계 비를 쓴다. */
  aspect?: number;
  className?: string;
  /** 무대 요소가 생기고 사라질 때. 전체 화면은 이 요소를 키운다(상자를 다시 재어 화면에 맞춘다). */
  onStageElement?: (element: HTMLDivElement | null) => void;
  children?: ReactNode;
}

/**
 * 미리보기 상자를 남는 공간에 맞춰 잡아 주는 무대.
 *
 * 비디오·자막 오버레이·도형 캔버스가 **같은 사각형**을 덮어야 하므로 상자 크기를
 * 재서 넘긴다. 검정 배경은 상자에만 칠한다 — 무대까지 검게 칠하면 남는 여백이
 * 비디오의 레터박스처럼 보여서, 영상이 잘린 것으로 읽힌다.
 */
export default function VideoStage({
  aspect = DEFAULT_ASPECT,
  className,
  onStageElement,
  children,
}: VideoStageProps) {
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const attach = useCallback(
    (el: HTMLDivElement | null) => {
      setStageEl(el);
      onStageElement?.(el);
    },
    [onStageElement]
  );
  const [size, setSize] = useState({width: 0, height: 0});

  useEffect(() => {
    if (!stageEl) return;
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setSize({width: rect.width, height: rect.height});
    });
    observer.observe(stageEl);
    return () => observer.disconnect();
  }, [stageEl]);

  const box = fitBox(size.width, size.height, aspect);
  // 아직 재기 전이면 폭 기준으로 그려 둔다 — 첫 프레임이 비어 보이지 않게.
  const measured = box.width > 0 && box.height > 0;

  return (
    <div
      ref={attach}
      className={cn(
        'flex min-h-0 min-w-0 flex-1 items-center justify-center',
        // 전체 화면에서는 여백 없이 검게 둔다.
        '[&:fullscreen]:bg-black [&:fullscreen]:p-0',
        className
      )}
      data-testid="video-stage"
    >
      <div
        className="relative overflow-hidden bg-black"
        style={
          measured
            ? {width: box.width, height: box.height}
            : {width: '100%', aspectRatio: aspect}
        }
        data-testid="video-stage-box"
        data-measured={measured || undefined}
      >
        {children}
      </div>
    </div>
  );
}
