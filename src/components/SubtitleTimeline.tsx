import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {ZoomIn, ZoomOut} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {formatAssTime} from '@/lib/convert';
import type {AssCue} from '@/lib/document';
import {
  keyframeRange,
  moveKeyframe,
  shiftTrack,
  trackSpan,
  type ShapeTrack,
} from '@/lib/shapes';
import {
  assignLanes,
  computeDrag,
  computeKeyframeDrag,
  computeTrackShift,
  DRAG_THRESHOLD_PX,
  laneCount,
  shapeSnapTargets,
  snapTargetsFor,
  tickTimes,
  timeToX,
  xToTime,
  type DragMode,
} from '@/lib/timeline';
import {visibleText} from '@/lib/tags';
import {cn} from '@/ui/cn';

export interface SubtitleTimelineLabels {
  zoomIn: string;
  zoomOut: string;
  ruler: string;
  empty: string;
  shapes: string;
  shapesEmpty: string;
}

const DEFAULT_LABELS: SubtitleTimelineLabels = {
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  ruler: 'Seek',
  empty: 'No cues on the timeline yet.',
  shapes: 'Shapes',
  shapesEmpty: 'No shapes yet. Draw one under the video.',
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
/** 자막 레인과 도형 레인 사이의 구분 띠 높이. */
const SHAPE_DIVIDER = 6;
/** ◆ 에 초점을 두고 ← · → 로 옮기는 걸음(초). Shift 를 누르면 1초다. */
const KEYFRAME_STEP = 0.1;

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
  /** 주면 자막 레인 아래에 도형 레인(트랙마다 한 줄)을 그린다. */
  shapeTracks?: ShapeTrack[];
  selectedShapeId?: string | null;
  onSelectShape?: (id: string) => void;
  /** 도형을 끄는 동안의 트랙(미리보기가 따라 그린다). 끌기가 끝나거나 물리면 null. */
  onShapeDraft?: (track: ShapeTrack | null) => void;
  /** ◆ 를 끌어 놓았을 때 한 번. */
  onMoveShapeKeyframe?: (id: string, fromSeconds: number, toSeconds: number) => void;
  /** 막대를 끌어 놓았을 때 한 번. */
  onShiftShapeTrack?: (id: string, deltaSeconds: number) => void;
  /** ◆ 에 초점을 두고 Delete. 키프레임이 하나뿐이면 부르지 않는다. */
  onRemoveShapeKeyframe?: (id: string, timeSeconds: number) => void;
}

/** 도형 레인의 끌기. ◆ 에서 시작하면 키프레임(`time`), 막대에서 시작하면 트랙 전체다. */
interface ShapeDragState {
  track: ShapeTrack;
  time?: number;
  originX: number;
  /** 문턱(`DRAG_THRESHOLD_PX`)을 넘었는가. 넘지 않고 놓으면 누르기다. */
  moving: boolean;
  current: ShapeTrack;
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
  shapeTracks,
  selectedShapeId = null,
  onSelectShape,
  onShapeDraft,
  onMoveShapeKeyframe,
  onShiftShapeTrack,
  onRemoveShapeKeyframe,
}: SubtitleTimelineProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pxPerSecond, setPxPerSecond] = useState(20);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [shapeDrag, setShapeDrag] = useState<ShapeDragState | null>(null);
  // 끈 뒤에 따라오는 click 은 누르기가 아니다.
  const suppressClick = useRef(false);

  const span = Math.max(
    duration,
    ...cues.map(cue => cue.end),
    ...(shapeTracks ?? []).map(track => trackSpan(track)?.end ?? 0),
    1
  );
  const contentWidth = timeToX(span, pxPerSecond);
  const lanes = useMemo(() => assignLanes(cues), [cues]);
  const rows = laneCount(lanes);
  const shapeTop = RULER_HEIGHT + rows * LANE_HEIGHT + SHAPE_DIVIDER;
  const shapeRows = shapeTracks ? Math.max(1, shapeTracks.length) : 0;
  const contentHeight = shapeTracks
    ? shapeTop + shapeRows * LANE_HEIGHT
    : RULER_HEIGHT + rows * LANE_HEIGHT;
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

  const startShapeDrag = (e: React.PointerEvent, track: ShapeTrack, time?: number) => {
    if (readOnly || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setShapeDrag({track, time, originX: e.clientX, moving: false, current: track});
  };

  const moveShapeDrag = (e: React.PointerEvent) => {
    if (!shapeDrag) return;
    const dx = e.clientX - shapeDrag.originX;
    if (!shapeDrag.moving && Math.abs(dx) < DRAG_THRESHOLD_PX) return;
    const {track, time} = shapeDrag;
    const delta = xToTime(dx, pxPerSecond);
    const snap = {
      snapTargets: shapeSnapTargets(
        cues,
        shapeTracks ?? [],
        {trackId: track.id, time},
        currentTime
      ),
      snapTolerance: xToTime(SNAP_PX, pxPerSecond),
    };
    let current: ShapeTrack;
    if (time !== undefined) {
      const to = computeKeyframeDrag(time, delta, {
        ...snap,
        ...keyframeRange(track, time),
      });
      current = moveKeyframe(track, time, to);
    } else {
      const span = trackSpan(track);
      current = span ? shiftTrack(track, computeTrackShift(span, delta, snap)) : track;
    }
    setShapeDrag({...shapeDrag, moving: true, current});
    onShapeDraft?.(current);
  };

  const endShapeDrag = () => {
    if (!shapeDrag) return;
    const {track, time, moving, current} = shapeDrag;
    setShapeDrag(null);
    if (!moving) return;
    suppressClick.current = true;
    onShapeDraft?.(null);
    if (current === track) return;
    if (time !== undefined) {
      const index = track.keyframes.findIndex(frame => frame.time === time);
      const moved = sortedTimes(current)[sortedIndex(track, index)];
      if (moved !== undefined) onMoveShapeKeyframe?.(track.id, time, moved);
    } else {
      const before = trackSpan(track);
      const after = trackSpan(current);
      if (before && after) onShiftShapeTrack?.(track.id, after.start - before.start);
    }
  };

  // Esc 로 끌기를 물린다.
  useEffect(() => {
    if (!shapeDrag?.moving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setShapeDrag(null);
      suppressClick.current = true;
      onShapeDraft?.(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shapeDrag?.moving, onShapeDraft]);

  /** ◆ 의 키: ← · → 로 옮기고 Delete · Backspace 로 지운다. */
  const keyframeKeyDown = (e: React.KeyboardEvent, track: ShapeTrack, time: number) => {
    if (readOnly) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      const step = (e.shiftKey ? 1 : KEYFRAME_STEP) * (e.key === 'ArrowLeft' ? -1 : 1);
      const {min, max} = keyframeRange(track, time);
      const to = Math.min(max, Math.max(min, time + step));
      if (to !== time) onMoveShapeKeyframe?.(track.id, time, to);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (track.keyframes.length > 1) onRemoveShapeKeyframe?.(track.id, time);
    }
  };

  /** 이번 click 이 끌기 끝에 따라온 것이면 삼킨다. */
  const takeClick = () => {
    if (!suppressClick.current) return true;
    suppressClick.current = false;
    return false;
  };

  // 끄는 동안에는 끌고 있는 트랙을 대신 그린다.
  const laneTracks = shapeDrag?.moving
    ? (shapeTracks ?? []).map(track =>
        track.id === shapeDrag.track.id ? shapeDrag.current : track
      )
    : shapeTracks;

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
          style={{width: contentWidth, height: contentHeight}}
          onPointerMove={e => {
            moveDrag(e);
            moveShapeDrag(e);
          }}
          onPointerUp={() => {
            endDrag();
            endShapeDrag();
          }}
          onPointerCancel={() => {
            endDrag();
            if (shapeDrag?.moving) onShapeDraft?.(null);
            setShapeDrag(null);
          }}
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
              <Hint key={cue.id} label={visibleText(cue.text)}>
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
                  <span className="truncate">
                    {visibleText(cue.text).replace(/\n/g, ' ') || ' '}
                  </span>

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

          {/* 도형 레인: 트랙마다 한 줄. 막대는 첫 키프레임부터 끝 키프레임까지, ◆ 는 키프레임마다. */}
          {shapeTracks && (
            <div
              className="absolute inset-x-0 border-t border-dashed"
              style={{
                top: shapeTop - SHAPE_DIVIDER / 2,
                height: shapeRows * LANE_HEIGHT,
              }}
              role="group"
              aria-label={t.shapes}
              data-testid="timeline-shape-lane"
            >
              {shapeTracks.length === 0 && (
                <p
                  className="sticky left-0 inline-block px-2 text-[11px] leading-7 text-muted-foreground"
                  data-testid="shape-empty"
                >
                  {t.shapesEmpty}
                </p>
              )}
              {(laneTracks ?? []).map((track, index) => {
                const range = trackSpan(track);
                const origin = shapeTracks[index] ?? track;
                const selected = track.id === selectedShapeId;
                const left = range ? timeToX(range.start, pxPerSecond) : 0;
                const width = range
                  ? Math.max(2, timeToX(range.end - range.start, pxPerSecond))
                  : 0;
                return (
                  <div
                    key={track.id}
                    className="absolute inset-x-0"
                    style={{
                      top: SHAPE_DIVIDER / 2 + index * LANE_HEIGHT,
                      height: LANE_HEIGHT,
                    }}
                    data-testid="shape-track"
                    data-shape-id={track.id}
                    data-selected={selected || undefined}
                  >
                    {range && (
                      <button
                        type="button"
                        className={cn(
                          'absolute flex items-center gap-1 overflow-hidden rounded-sm border px-1 text-left text-[11px]',
                          !readOnly && 'cursor-grab active:cursor-grabbing',
                          selected ? 'ring-2 ring-primary' : 'hover:brightness-110'
                        )}
                        style={{
                          left,
                          width,
                          top: 2,
                          height: LANE_HEIGHT - 4,
                          backgroundColor: `${track.color}33`,
                          borderColor: `${track.color}99`,
                        }}
                        onPointerDown={e => startShapeDrag(e, origin)}
                        onClick={() => {
                          if (takeClick()) onSelectShape?.(track.id);
                        }}
                        data-testid="shape-track-bar"
                        data-dragging={
                          (shapeDrag?.moving &&
                            shapeDrag.time === undefined &&
                            shapeDrag.track.id === track.id) ||
                          undefined
                        }
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{backgroundColor: track.color}}
                          aria-hidden="true"
                        />
                        <span className="truncate">{track.name}</span>
                      </button>
                    )}
                    {track.keyframes.map((frame, frameIndex) => (
                      <button
                        // 자리로 키를 준다 — 시각이 바뀌어도 초점이 남는다.
                        key={frameIndex}
                        type="button"
                        className={cn(
                          'absolute z-10 h-3 w-3 -translate-x-1/2 rotate-45 cursor-ew-resize border border-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          selected ? 'bg-primary' : 'bg-foreground/70'
                        )}
                        style={{
                          left: timeToX(frame.time, pxPerSecond),
                          top: LANE_HEIGHT / 2 - 6,
                        }}
                        aria-label={`${track.name} ${formatAssTime(frame.time * 1000)}`}
                        onPointerDown={e =>
                          startShapeDrag(e, origin, origin.keyframes[frameIndex]?.time)
                        }
                        onClick={() => {
                          if (!takeClick()) return;
                          onSelectShape?.(track.id);
                          onSeek?.(frame.time);
                        }}
                        onKeyDown={e => keyframeKeyDown(e, origin, frame.time)}
                        data-testid="shape-keyframe"
                        data-time={frame.time}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}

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

/** 시각 순으로 늘어선 키프레임 시각. */
function sortedTimes(track: ShapeTrack): number[] {
  return track.keyframes.map(frame => frame.time).sort((a, b) => a - b);
}

/** `index` 번째 키프레임이 시각 순으로 몇 번째인가. 옮겨도 이웃을 넘지 않으므로 순서는 그대로다. */
function sortedIndex(track: ShapeTrack, index: number): number {
  return sortedTimes(track).indexOf(track.keyframes[index]?.time);
}
