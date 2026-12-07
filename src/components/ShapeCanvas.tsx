import {useCallback, useEffect, useRef, useState} from 'react';

import {Circle, Ellipse, Layer, Line, Rect, Stage} from 'react-konva';

import {interpolateShape, MIN_VERTICES} from '@/lib/shapes';
import type {ShapeKind, ShapePoint, ShapeTrack} from '@/lib/shapes';

/** 드래그 두 점으로 끝나는 도형(누르고 끌어서 그린다). */
const DRAG_KINDS: ShapeKind[] = ['line', 'rectangle', 'circle'];
/** 클릭을 반복해 정점을 쌓는 도형. */
const CLICK_KINDS: ShapeKind[] = ['polygon', 'polyline'];

const HANDLE_RADIUS = 5;

export interface ShapeCanvasProps {
  tracks: ShapeTrack[];
  /** 문서 좌표계(PlayResX/Y). 표시 좌표와의 환산 기준. */
  playRes: {width: number; height: number};
  currentTime: number;
  selectedId?: string | null;
  /** 그리기 도구. null 이면 선택·정점 편집만 한다. */
  tool?: ShapeKind | null;
  readOnly?: boolean;
  onSelect?: (id: string | null) => void;
  /** 새 도형을 그렸을 때. 좌표는 PlayRes 기준. */
  onCreate?: (kind: ShapeKind, points: ShapePoint[]) => void;
  /** 정점을 옮겼을 때. 호출자가 현재 시각의 키프레임으로 기록한다. */
  onVertices?: (trackId: string, points: ShapePoint[]) => void;
}

/**
 * 미리보기 위에 얹는 도형 편집 캔버스.
 *
 * 좌표는 항상 PlayRes 기준으로 주고받고, 표시 크기와의 환산만 여기서 한다 —
 * 창 크기가 바뀌어도 문서에 적히는 값은 그대로다.
 */
export default function ShapeCanvas({
  tracks,
  playRes,
  currentTime,
  selectedId = null,
  tool = null,
  readOnly = false,
  onSelect,
  onCreate,
  onVertices,
}: ShapeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 0, height: 0});
  const [draft, setDraft] = useState<ShapePoint[]>([]);
  const [dragPreview, setDragPreview] = useState<ShapePoint[] | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setSize({width: rect.width, height: rect.height});
    });
    observer.observe(el);
    setSize({width: el.clientWidth, height: el.clientHeight});
    return () => observer.disconnect();
  }, []);

  const scale = size.width > 0 ? size.width / playRes.width : 0;
  const toDisplay = useCallback(
    (point: ShapePoint) => ({
      x: point.x * scale,
      y: point.y * scale,
    }),
    [scale]
  );
  const toDoc = useCallback(
    (x: number, y: number): ShapePoint =>
      scale > 0 ? {x: Math.round(x / scale), y: Math.round(y / scale)} : {x: 0, y: 0},
    [scale]
  );

  const flatten = (points: ShapePoint[]): number[] =>
    points.flatMap(point => {
      const {x, y} = toDisplay(point);
      return [x, y];
    });

  const finishDraft = useCallback(
    (points: ShapePoint[]) => {
      if (!tool) return;
      if (points.length >= MIN_VERTICES[tool]) {
        onCreate?.(tool, points);
      }
      setDraft([]);
      setDragPreview(null);
    },
    [tool, onCreate]
  );

  const handlePointerDown = (e: {
    evt: PointerEvent;
    target: {
      getStage: () => {getPointerPosition: () => {x: number; y: number} | null} | null;
    };
  }) => {
    if (readOnly) return;
    const position = e.target.getStage()?.getPointerPosition();
    if (!position) return;
    const point = toDoc(position.x, position.y);

    if (!tool) {
      // 도구가 없으면 빈 곳을 눌렀을 때 선택 해제.
      onSelect?.(null);
      return;
    }
    if (tool === 'point') {
      finishDraft([point]);
      return;
    }
    if (DRAG_KINDS.includes(tool)) {
      setDragPreview([point, point]);
      return;
    }
    setDraft(current => [...current, point]);
  };

  const handlePointerMove = (e: {
    target: {
      getStage: () => {getPointerPosition: () => {x: number; y: number} | null} | null;
    };
  }) => {
    if (!dragPreview) return;
    const position = e.target.getStage()?.getPointerPosition();
    if (!position) return;
    setDragPreview([dragPreview[0], toDoc(position.x, position.y)]);
  };

  const handlePointerUp = () => {
    if (dragPreview) {
      finishDraft(dragPreview);
    }
  };

  // 폴리곤/폴리라인은 더블클릭으로 마무리한다.
  const handleDoubleClick = () => {
    if (tool && CLICK_KINDS.includes(tool) && draft.length > 0) {
      finishDraft(draft);
    }
  };

  const renderShape = (track: ShapeTrack, points: ShapePoint[]) => {
    const selected = track.id === selectedId;
    const common = {
      opacity: track.opacity,
      onPointerDown: () => onSelect?.(track.id),
    };
    const strokeWidth = Math.max(1, track.strokeWidth * scale);

    switch (track.kind) {
      case 'rectangle': {
        const a = toDisplay(points[0]);
        const b = toDisplay(points[1]);
        return (
          <Rect
            key={track.id}
            x={Math.min(a.x, b.x)}
            y={Math.min(a.y, b.y)}
            width={Math.abs(b.x - a.x)}
            height={Math.abs(b.y - a.y)}
            fill={track.color}
            stroke={selected ? '#ffffff' : undefined}
            strokeWidth={selected ? 1 : 0}
            {...common}
          />
        );
      }
      case 'circle': {
        const center = toDisplay(points[0]);
        const corner = toDisplay(points[1]);
        return (
          <Ellipse
            key={track.id}
            x={center.x}
            y={center.y}
            radiusX={Math.abs(corner.x - center.x)}
            radiusY={Math.abs(corner.y - center.y)}
            fill={track.color}
            stroke={selected ? '#ffffff' : undefined}
            strokeWidth={selected ? 1 : 0}
            {...common}
          />
        );
      }
      case 'point': {
        const center = toDisplay(points[0]);
        return (
          <Circle
            key={track.id}
            x={center.x}
            y={center.y}
            radius={Math.max(2, track.strokeWidth * scale)}
            fill={track.color}
            {...common}
          />
        );
      }
      case 'polygon':
        return (
          <Line
            key={track.id}
            points={flatten(points)}
            closed
            fill={track.color}
            stroke={selected ? '#ffffff' : undefined}
            strokeWidth={selected ? 1 : 0}
            {...common}
          />
        );
      case 'line':
      case 'polyline':
        return (
          <Line
            key={track.id}
            points={flatten(points)}
            stroke={track.color}
            strokeWidth={strokeWidth}
            lineCap="round"
            lineJoin="round"
            {...common}
          />
        );
    }
  };

  const editing = !readOnly && selectedId !== null && tool === null;

  return (
    <div
      ref={wrapRef}
      className="absolute inset-0"
      style={{pointerEvents: readOnly ? 'none' : 'auto'}}
      data-testid="shape-canvas"
      data-scale={scale}
    >
      {size.width > 0 && (
        <Stage
          width={size.width}
          height={size.height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDblClick={handleDoubleClick}
          style={{cursor: tool ? 'crosshair' : 'default'}}
        >
          <Layer>
            {tracks.map(track => {
              const points = interpolateShape(track, currentTime);
              return points ? renderShape(track, points) : null;
            })}

            {/* 그리는 중인 도형 미리보기 */}
            {draft.length > 0 && (
              <Line
                points={flatten(draft)}
                stroke="#22d3ee"
                strokeWidth={2}
                dash={[4, 4]}
                closed={tool === 'polygon'}
              />
            )}
            {dragPreview && (
              <Line
                points={flatten(dragPreview)}
                stroke="#22d3ee"
                strokeWidth={2}
                dash={[4, 4]}
                closed={tool === 'rectangle'}
              />
            )}

            {/* 선택된 도형의 정점 핸들 */}
            {editing &&
              (() => {
                const track = tracks.find(item => item.id === selectedId);
                const points = track ? interpolateShape(track, currentTime) : null;
                if (!track || !points) return null;
                return points.map((point, index) => {
                  const display = toDisplay(point);
                  return (
                    <Circle
                      key={`${track.id}-${index}`}
                      x={display.x}
                      y={display.y}
                      radius={HANDLE_RADIUS}
                      fill="#ffffff"
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      draggable
                      onDragEnd={e => {
                        const next = points.map((original, i) =>
                          i === index ? toDoc(e.target.x(), e.target.y()) : original
                        );
                        onVertices?.(track.id, next);
                      }}
                    />
                  );
                });
              })()}
          </Layer>
        </Stage>
      )}
    </div>
  );
}
