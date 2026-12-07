import {useCallback, useMemo, useRef, useState} from 'react';

import {ZoomIn, ZoomOut} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {formatAssTime} from '@/lib/convert';
import type {AssCue} from '@/lib/document';
import {
  assignLanes,
  computeDrag,
  laneCount,
  snapTargetsFor,
  tickTimes,
  timeToX,
  xToTime,
  type DragMode,
} from '@/lib/timeline';
import {cn} from '@/ui/cn';

export interface SubtitleTimelineLabels {
  zoomIn: string;
  zoomOut: string;
  ruler: string;
  empty: string;
}

const DEFAULT_LABELS: SubtitleTimelineLabels = {
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  ruler: 'Seek',
  empty: 'No cues on the timeline yet.',
};

const LANE_HEIGHT = 28;
const RULER_HEIGHT = 24;
const MIN_PX_PER_SECOND = 2;
const MAX_PX_PER_SECOND = 400;
const ZOOM_FACTOR = 1.5;
/** 스냅이 걸리는 픽셀 거리. 배율에 따라 초로 환산해 쓴다. */
const SNAP_PX = 6;
/** 리사이즈 손잡이의 폭. 이보다 짧은 블록은 이동만 가능하다. */
const HANDLE_PX = 6;

export interface SubtitleTimelineProps {
  cues: AssCue[];
  /** 비디오 길이(초). 눈금과 이동 상한을 정한다. */
  duration: number;
  currentTime?: number;
  selectedId?: string | null;
  labels?: Partial<SubtitleTimelineLabels>;
  readOnly?: boolean;
  className?: string;
  onSelect?: (id: string) => void;
  onSeek?: (seconds: number) => void;
  /** 드래그가 끝났을 때 한 번만 호출된다(undo 스택에 한 스텝으로 남도록). */
  onCommit?: (id: string, times: {start: number; end: number}) => void;
}

interface DragState {
  id: string;
  mode: DragMode;
  originX: number;
  origin: {start: number; end: number};
  current: {start: number; end: number};
}

export default function SubtitleTimeline({
  cues,
  duration,
  currentTime = 0,
  selectedId = null,
  labels,
  readOnly = false,
  className,
  onSelect,
  onSeek,
  onCommit,
}: SubtitleTimelineProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pxPerSecond, setPxPerSecond] = useState(20);
  const [drag, setDrag] = useState<DragState | null>(null);

  const span = Math.max(duration, ...cues.map(cue => cue.end), 1);
  const contentWidth = timeToX(span, pxPerSecond);
  const lanes = useMemo(() => assignLanes(cues), [cues]);
  const rows = laneCount(lanes);
  const ticks = useMemo(() => tickTimes(span, pxPerSecond), [span, pxPerSecond]);

  const zoom = (factor: number) =>
    setPxPerSecond(value =>
      Math.min(MAX_PX_PER_SECOND, Math.max(MIN_PX_PER_SECOND, value * factor))
    );

  const seekFromEvent = useCallback(
    (clientX: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left + el.scrollLeft;
      onSeek?.(Math.max(0, Math.min(span, xToTime(x, pxPerSecond))));
    },
    [onSeek, pxPerSecond, span]
  );

  // 드래그 중에는 스토어를 건드리지 않고 로컬 상태로만 미리 보여 준다. 커밋을
  // pointerup 한 번으로 모으면 undo 스택에도 한 스텝만 남는다.
  const startDrag = (e: React.PointerEvent, cue: AssCue, mode: DragMode) => {
    if (readOnly) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect?.(cue.id);
    setDrag({
      id: cue.id,
      mode,
      originX: e.clientX,
      origin: {start: cue.start, end: cue.end},
      current: {start: cue.start, end: cue.end},
    });
  };

  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    const deltaSeconds = xToTime(e.clientX - drag.originX, pxPerSecond);
    setDrag({
      ...drag,
      current: computeDrag(drag.mode, drag.origin, deltaSeconds, {
        snapTargets: snapTargetsFor(cues, drag.id, currentTime),
        snapTolerance: xToTime(SNAP_PX, pxPerSecond),
        maxSeconds: span,
      }),
    });
  };

  const endDrag = () => {
    if (!drag) return;
    const moved =
      drag.current.start !== drag.origin.start || drag.current.end !== drag.origin.end;
    if (moved) {
      onCommit?.(drag.id, drag.current);
    }
    setDrag(null);
  };

  return (
    <div
      className={cn('flex min-h-0 flex-col', className)}
      data-testid="subtitle-timeline"
    >
      <div className="flex shrink-0 items-center gap-1 border-b p-1">
        <Hint label={t.zoomOut}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => zoom(1 / ZOOM_FACTOR)}
            aria-label={t.zoomOut}
            data-testid="timeline-zoom-out"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
        <Hint label={t.zoomIn}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => zoom(ZOOM_FACTOR)}
            aria-label={t.zoomIn}
            data-testid="timeline-zoom-in"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
        <span className="ml-1 font-mono text-xs tabular-nums text-muted-foreground">
          {formatAssTime(currentTime * 1000)}
        </span>
      </div>

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto"
        onWheel={e => {
          // Ctrl/Cmd + 휠은 확대, 단독 휠은 가로 스크롤(브라우저 기본).
          if (e.ctrlKey || e.metaKey) {
            zoom(e.deltaY < 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR);
          }
        }}
      >
        <div
          className="relative"
          style={{width: contentWidth, height: RULER_HEIGHT + rows * LANE_HEIGHT}}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* 눈금자 — 누르면 그 시각으로 시크한다. */}
          <div
            className="sticky top-0 z-20 cursor-pointer border-b bg-muted"
            style={{height: RULER_HEIGHT}}
            role="slider"
            aria-label={t.ruler}
            aria-valuemin={0}
            aria-valuemax={Math.round(span)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={-1}
            data-testid="timeline-ruler"
            onPointerDown={e => seekFromEvent(e.clientX)}
          >
            {ticks.map(time => (
              <div
                key={time}
                className="absolute top-0 h-full border-l border-border/70 pl-1 text-[10px] leading-6 text-muted-foreground"
                style={{left: timeToX(time, pxPerSecond)}}
              >
                {formatAssTime(time * 1000).replace(/^0:/, '')}
              </div>
            ))}
          </div>

          {/* 큐 블록 */}
          {cues.map(cue => {
            const live = drag?.id === cue.id ? drag.current : cue;
            const left = timeToX(live.start, pxPerSecond);
            const width = Math.max(2, timeToX(live.end - live.start, pxPerSecond));
            const lane = lanes.get(cue.id) ?? 0;
            const resizable = !readOnly && width > HANDLE_PX * 3;
            return (
              <Hint key={cue.id} label={cue.text}>
                <div
                  data-testid="timeline-cue"
                  data-cue-id={cue.id}
                  data-selected={cue.id === selectedId || undefined}
                  className={cn(
                    'absolute flex items-center overflow-hidden rounded-sm border px-1 text-[11px]',
                    cue.kind === 'comment'
                      ? 'border-dashed border-muted-foreground/50 bg-muted text-muted-foreground'
                      : 'border-primary/40 bg-primary/25',
                    cue.id === selectedId && 'ring-2 ring-primary',
                    readOnly ? 'cursor-default' : 'cursor-grab'
                  )}
                  style={{
                    left,
                    width,
                    top: RULER_HEIGHT + lane * LANE_HEIGHT + 2,
                    height: LANE_HEIGHT - 4,
                  }}
                  onPointerDown={e => startDrag(e, cue, 'move')}
                >
                  <span className="truncate">{cue.text || ' '}</span>

                  {resizable && (
                    <>
                      <span
                        data-testid="timeline-resize-start"
                        className="absolute inset-y-0 left-0 cursor-ew-resize"
                        style={{width: HANDLE_PX}}
                        onPointerDown={e => startDrag(e, cue, 'resize-start')}
                      />
                      <span
                        data-testid="timeline-resize-end"
                        className="absolute inset-y-0 right-0 cursor-ew-resize"
                        style={{width: HANDLE_PX}}
                        onPointerDown={e => startDrag(e, cue, 'resize-end')}
                      />
                    </>
                  )}
                </div>
              </Hint>
            );
          })}

          {/* 플레이헤드 */}
          <div
            className="pointer-events-none absolute top-0 z-30 w-px bg-red-500"
            style={{left: timeToX(currentTime, pxPerSecond), bottom: 0}}
            data-testid="timeline-playhead"
          >
            <span className="absolute -left-1 top-0 h-2 w-2 rounded-full bg-red-500" />
          </div>
        </div>
      </div>

      {cues.length === 0 && (
        <p className="p-2 text-xs text-muted-foreground" data-testid="timeline-empty">
          {t.empty}
        </p>
      )}
    </div>
  );
}
