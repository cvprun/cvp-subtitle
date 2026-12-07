/**
 * 자막 도형 트랙 — 키프레임 보간 + ASS 드로잉 생성.
 *
 * 도형은 ASS 파일에 "그려진 결과"(`\p1` 드로잉 Dialogue)로 들어가지만, 편집의
 * 소스 오브 트루스는 여기 정의한 키프레임 모델이고 사이드카 JSON 에 따로 저장한다.
 *
 * 좌표계는 문서의 PlayResX/Y 다. 드로잉 좌표는 `\an7\pos(minX,minY)` 로 앵커를
 * 잡고 bbox 원점 기준 상대좌표로 적는다 — libass 는 드로잉의 bounding box 를
 * 정렬 기준으로 삼기 때문에, 절대좌표를 그대로 적으면 도형이 bbox 만큼 밀린다.
 */

export type ShapeKind =
  'polygon' | 'polyline' | 'rectangle' | 'line' | 'point' | 'circle';

export interface ShapePoint {
  x: number;
  y: number;
}

export interface ShapeKeyframe {
  /** 초. 트랙 안에서 오름차순. */
  time: number;
  points: ShapePoint[];
}

export interface ShapeTrack {
  id: string;
  kind: ShapeKind;
  name: string;
  /** 채움/선 색 `#RRGGBB`. */
  color: string;
  /** 0~1. */
  opacity: number;
  /** 선 도형의 두께, point 의 반지름(PlayRes 단위). */
  strokeWidth: number;
  /** 보간 산출 간격(ms). 작을수록 부드럽고 라인 수가 늘어난다. */
  stepMs: number;
  layer: number;
  keyframes: ShapeKeyframe[];
}

/** 지오메트리별 정점 수. 한 트랙의 모든 키프레임은 이 수를 지켜야 한다. */
export const VERTEX_COUNT: Record<ShapeKind, number | 'variable'> = {
  point: 1,
  line: 2,
  rectangle: 2,
  circle: 2,
  polygon: 'variable',
  polyline: 'variable',
};

/** 지오메트리별 최소 정점 수. */
export const MIN_VERTICES: Record<ShapeKind, number> = {
  point: 1,
  line: 2,
  rectangle: 2,
  circle: 2,
  polygon: 3,
  polyline: 2,
};

export const DEFAULT_STEP_MS = 100;

/** 원을 4개의 3차 베지어로 근사할 때 쓰는 상수. */
const KAPPA = 0.5522847498307936;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sortKeyframes(keyframes: ShapeKeyframe[]): ShapeKeyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

/** 트랙이 화면에 나타나는 구간. 키프레임이 없으면 null. */
export function trackSpan(track: ShapeTrack): {start: number; end: number} | null {
  const frames = sortKeyframes(track.keyframes);
  if (frames.length === 0) return null;
  return {start: frames[0].time, end: frames[frames.length - 1].time};
}

/**
 * 특정 시각의 정점 위치. 키프레임 사이는 정점끼리 선형 보간한다. 구간 밖이면 null
 * (그리지 않는다). 키프레임이 하나뿐이면 그 시각에만 나타난다.
 */
export function interpolateShape(
  track: ShapeTrack,
  timeSeconds: number
): ShapePoint[] | null {
  const frames = sortKeyframes(track.keyframes);
  if (frames.length === 0) return null;

  const first = frames[0];
  const last = frames[frames.length - 1];
  if (timeSeconds < first.time || timeSeconds > last.time) return null;
  if (frames.length === 1) return first.points.map(point => ({...point}));

  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (timeSeconds < a.time || timeSeconds > b.time) continue;

    const span = b.time - a.time;
    const t = span > 0 ? (timeSeconds - a.time) / span : 0;
    // 정점 수가 어긋난 키프레임은 보간할 수 없으므로 앞 프레임을 그대로 쓴다.
    if (a.points.length !== b.points.length) {
      return a.points.map(point => ({...point}));
    }
    return a.points.map((point, index) => ({
      x: lerp(point.x, b.points[index].x, t),
      y: lerp(point.y, b.points[index].y, t),
    }));
  }

  return last.points.map(point => ({...point}));
}

/**
 * 새 키프레임의 모양. 키프레임 사이면 보간한 모양이고, 범위 밖이면 가장 가까운 끝 키프레임의 모양이다. 그래야
 * 키프레임이 하나뿐인 트랙에도 다른 시각에 키프레임을 더할 수 있다(`interpolateShape` 는 범위 밖에서 null 이다).
 */
export function keyframeShapeAt(
  track: ShapeTrack,
  timeSeconds: number
): ShapePoint[] | null {
  const frames = sortKeyframes(track.keyframes);
  if (frames.length === 0) return null;
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (timeSeconds < first.time) return first.points.map(point => ({...point}));
  if (timeSeconds > last.time) return last.points.map(point => ({...point}));
  return interpolateShape(track, timeSeconds);
}

function round(value: number): number {
  return Math.round(value);
}

/** 사각형의 두 대각 점 → 네 꼭짓점. */
export function rectangleCorners(points: ShapePoint[]): ShapePoint[] {
  const [a, b] = points;
  return [
    {x: a.x, y: a.y},
    {x: b.x, y: a.y},
    {x: b.x, y: b.y},
    {x: a.x, y: b.y},
  ];
}

/**
 * 폴리라인을 두께를 가진 닫힌 폴리곤으로 바꾼다. ASS 드로잉에는 선 두께 개념이
 * 없어서(획은 항상 채움이다) 한쪽으로 밀고 반대쪽으로 되돌아오는 띠를 만든다.
 */
export function strokePath(points: ShapePoint[], width: number): ShapePoint[] {
  const half = Math.max(width, 1) / 2;
  if (points.length < 2) return [];

  const normals: ShapePoint[] = points.map((_, index) => {
    const prev = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const length = Math.hypot(dx, dy) || 1;
    // 진행 방향의 법선. 꺾이는 지점은 앞뒤 평균 방향을 쓴다(마이터 생략).
    return {x: -dy / length, y: dx / length};
  });

  const left = points.map((point, index) => ({
    x: point.x + normals[index].x * half,
    y: point.y + normals[index].y * half,
  }));
  const right = points
    .map((point, index) => ({
      x: point.x - normals[index].x * half,
      y: point.y - normals[index].y * half,
    }))
    .reverse();

  return [...left, ...right];
}

function polygonDrawing(points: ShapePoint[], origin: ShapePoint): string {
  const [first, ...rest] = points;
  const parts = [`m ${round(first.x - origin.x)} ${round(first.y - origin.y)}`];
  if (rest.length > 0) {
    parts.push(
      `l ${rest.map(p => `${round(p.x - origin.x)} ${round(p.y - origin.y)}`).join(' ')}`
    );
  }
  return parts.join(' ');
}

/** 중심 + 모서리 점으로 정의된 타원을 4개의 3차 베지어로 그린다. */
function ellipseDrawing(points: ShapePoint[], origin: ShapePoint): string {
  const [center, corner] = points;
  const rx = Math.abs(corner.x - center.x);
  const ry = Math.abs(corner.y - center.y);
  const cx = center.x - origin.x;
  const cy = center.y - origin.y;
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;

  const seg = (
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    x: number,
    y: number
  ) =>
    `b ${round(c1x)} ${round(c1y)} ${round(c2x)} ${round(c2y)} ${round(x)} ${round(y)}`;

  return [
    `m ${round(cx - rx)} ${round(cy)}`,
    seg(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry),
    seg(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy),
    seg(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry),
    seg(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy),
  ].join(' ');
}

/** 도형을 채움 폴리곤(또는 타원) 좌표 목록으로 정규화한다. */
export function shapeOutline(
  kind: ShapeKind,
  points: ShapePoint[],
  strokeWidth: number
): ShapePoint[] {
  switch (kind) {
    case 'polygon':
      return points;
    case 'rectangle':
      return rectangleCorners(points);
    case 'polyline':
    case 'line':
      return strokePath(points, strokeWidth);
    case 'point': {
      // 점은 반지름 strokeWidth 의 작은 원으로 그린다.
      const radius = Math.max(strokeWidth, 1);
      const [center] = points;
      return [center, {x: center.x + radius, y: center.y + radius}];
    }
    case 'circle':
      return points;
  }
}

export interface DrawingResult {
  /** `\pos` 에 넣을 앵커(도형 bbox 의 좌상단). */
  origin: ShapePoint;
  /** `\p1` 블록 안에 들어갈 드로잉 명령. */
  commands: string;
}

/**
 * 도형 하나를 ASS 드로잉으로. bbox 좌상단을 원점으로 잡고 상대좌표를 적는다.
 * 좌표가 비었거나 지오메트리에 필요한 정점 수를 못 채우면 null.
 */
export function shapeToDrawing(
  kind: ShapeKind,
  points: ShapePoint[],
  strokeWidth: number
): DrawingResult | null {
  if (points.length < MIN_VERTICES[kind]) return null;

  const isEllipse = kind === 'circle' || kind === 'point';
  const outline = shapeOutline(kind, points, strokeWidth);
  if (outline.length === 0) return null;

  const bboxPoints = isEllipse
    ? (() => {
        const [center, corner] = outline;
        const rx = Math.abs(corner.x - center.x);
        const ry = Math.abs(corner.y - center.y);
        return [
          {x: center.x - rx, y: center.y - ry},
          {x: center.x + rx, y: center.y + ry},
        ];
      })()
    : outline;

  const origin = {
    x: Math.floor(Math.min(...bboxPoints.map(p => p.x))),
    y: Math.floor(Math.min(...bboxPoints.map(p => p.y))),
  };

  return {
    origin,
    commands: isEllipse
      ? ellipseDrawing(outline, origin)
      : polygonDrawing(outline, origin),
  };
}

let trackSeq = 0;

export function createShapeTrack(
  kind: ShapeKind,
  points: ShapePoint[],
  timeSeconds: number,
  overrides: Partial<ShapeTrack> = {}
): ShapeTrack {
  trackSeq += 1;
  return {
    id: `shape_${trackSeq}_${kind}`,
    kind,
    name: kind,
    color: '#ff3b30',
    opacity: 1,
    strokeWidth: 4,
    stepMs: DEFAULT_STEP_MS,
    layer: 0,
    keyframes: [{time: timeSeconds, points: points.map(point => ({...point}))}],
    ...overrides,
  };
}

/**
 * 키프레임을 추가하거나(같은 시각이면) 덮어쓴다. 정점 수는 트랙 전체가 같아야
 * 보간이 가능하므로, 들어온 점 수가 다르면 기존 키프레임도 맞춰 잘라낸다.
 */
export function putKeyframe(
  track: ShapeTrack,
  timeSeconds: number,
  points: ShapePoint[]
): ShapeTrack {
  const others = track.keyframes.filter(
    frame => Math.abs(frame.time - timeSeconds) > 1e-6
  );
  const next: ShapeKeyframe = {
    time: timeSeconds,
    points: points.map(point => ({...point})),
  };
  return {...track, keyframes: sortKeyframes([...others, next])};
}

export function removeKeyframe(track: ShapeTrack, timeSeconds: number): ShapeTrack {
  return {
    ...track,
    keyframes: track.keyframes.filter(
      frame => Math.abs(frame.time - timeSeconds) > 1e-6
    ),
  };
}

/**
 * 정점을 더하거나 빼면 모든 키프레임에 같은 변경을 적용한다(D8). 정점 수가
 * 어긋난 키프레임이 생기면 보간이 불가능해지기 때문이다.
 */
export function setVertexCount(track: ShapeTrack, count: number): ShapeTrack {
  return {
    ...track,
    keyframes: track.keyframes.map(frame => {
      if (frame.points.length === count) return frame;
      if (frame.points.length > count) {
        return {...frame, points: frame.points.slice(0, count)};
      }
      // 부족한 만큼 마지막 정점을 복제해 채운다.
      const last = frame.points[frame.points.length - 1] ?? {x: 0, y: 0};
      const padded = [...frame.points];
      while (padded.length < count) padded.push({...last});
      return {...frame, points: padded};
    }),
  };
}

/** 키프레임 사이의 가장 작은 틈(초). 같은 시각의 키프레임 둘은 하나로 덮인다. */
export const MIN_KEYFRAME_GAP = 0.001;

/** 시각을 ms 단위로 맞춘다(끌기의 부동소수 찌꺼기를 걷는다). */
function roundTime(seconds: number): number {
  return Math.round(seconds * 1000) / 1000;
}

/** `timeSeconds` 의 키프레임이 갈 수 있는 범위. 이웃 키프레임을 넘지 못하고 0초 아래로 가지 못한다. */
export function keyframeRange(
  track: ShapeTrack,
  timeSeconds: number
): {min: number; max: number} {
  const times = sortKeyframes(track.keyframes).map(frame => frame.time);
  const index = times.findIndex(time => Math.abs(time - timeSeconds) <= 1e-6);
  const before = index > 0 ? times[index - 1] : undefined;
  const after = index >= 0 && index < times.length - 1 ? times[index + 1] : undefined;
  return {
    min: before === undefined ? 0 : before + MIN_KEYFRAME_GAP,
    max: after === undefined ? Number.POSITIVE_INFINITY : after - MIN_KEYFRAME_GAP,
  };
}

/** 키프레임 하나의 시각을 옮긴다. 정점은 그대로다. 이웃을 넘으면 그 앞에서 멈춘다. 없는 시각이면 그대로 돌려준다. */
export function moveKeyframe(
  track: ShapeTrack,
  fromSeconds: number,
  toSeconds: number
): ShapeTrack {
  const index = track.keyframes.findIndex(
    frame => Math.abs(frame.time - fromSeconds) <= 1e-6
  );
  if (index < 0) return track;
  const {min, max} = keyframeRange(track, fromSeconds);
  const time = roundTime(Math.min(max, Math.max(min, toSeconds)));
  if (time === track.keyframes[index].time) return track;
  const keyframes = track.keyframes.map((frame, at) =>
    at === index ? {...frame, time} : frame
  );
  return {...track, keyframes: sortKeyframes(keyframes)};
}

/** 트랙의 모든 키프레임을 함께 옮긴다. 첫 키프레임이 0초 아래로 가지 못한다. */
export function shiftTrack(track: ShapeTrack, deltaSeconds: number): ShapeTrack {
  const span = trackSpan(track);
  if (!span) return track;
  const delta = Math.max(deltaSeconds, -span.start);
  if (delta === 0) return track;
  return {
    ...track,
    keyframes: track.keyframes.map(frame => ({
      ...frame,
      time: roundTime(frame.time + delta),
    })),
  };
}
