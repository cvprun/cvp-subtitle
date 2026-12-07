import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import {cueAnchor} from '@/lib/anchor';
import type {AssCue, AssStyle} from '@/lib/document';
import {boxDeltaToDocument, documentToFraction, lockAxis} from '@/lib/stage';
import {visibleText} from '@/lib/tags';
import {cn} from '@/ui/cn';

export interface CueAnchorsLabels {
  /** 손잡이의 이름 앞에 붙인다(`기준점: 첫 줄`). */
  anchor: string;
  /** `\move` 로 움직이는 줄의 손잡이. */
  moving: string;
}

const DEFAULT_LABELS: CueAnchorsLabels = {
  anchor: 'Anchor',
  moving: 'Moves with \\move',
};

export interface CueAnchorsProps {
  /** 지금 화면에 보이는 줄(주석 제외). */
  cues: AssCue[];
  styles?: AssStyle[];
  playRes: {width: number; height: number};
  selectedId?: string | null;
  labels?: Partial<CueAnchorsLabels>;
  readOnly?: boolean;
  /** ◇ 를 눌렀을 때. */
  onSelect?: (id: string) => void;
  /** 끄는 동안의 자리(프레임당 한 번). 끌기가 끝나거나 물리면 null. */
  onDraft?: (id: string, position: {x: number; y: number} | null) => void;
  /** 놓았을 때 · 화살표 키로 옮겼을 때 한 번. 문서 좌표. */
  onMove?: (id: string, position: {x: number; y: number}) => void;
}

interface DragState {
  id: string;
  pointerX: number;
  pointerY: number;
  origin: {x: number; y: number};
  box: {width: number; height: number};
  current: {x: number; y: number};
  moved: boolean;
}

/** 이만큼(px) 움직이기 전의 끌기는 누르기다. */
const DRAG_THRESHOLD_PX = 3;

function rounded(point: {x: number; y: number}) {
  return {x: Math.round(point.x), y: Math.round(point.y)};
}

/**
 * 미리보기 위의 기준점 손잡이 층. 지금 보이는 줄마다 손잡이를 그린다 — 고른 줄은 채운 ◆, 다른 줄은 빈 ◇ 다. 층은
 * 포인터를 받지 않고 손잡이만 받는다.
 *
 * ◇ 를 누르면 그 줄을 고르고, ◆ 를 끌면 `\pos` 를 쓴다(Shift 는 한 축만). 손잡이에 초점이 있으면 화살표 키로 1(Shift 는
 * 10) 옮긴다. `\move` 가 있는 줄은 옮기지 않는다.
 */
export default function CueAnchors({
  cues,
  styles = [],
  playRes,
  selectedId = null,
  labels,
  readOnly = false,
  onSelect,
  onDraft,
  onMove,
}: CueAnchorsProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [drag, setDrag] = useState<DragState | null>(null);
  // 끄는 동안의 초안은 프레임마다 한 번만 올린다(렌더러는 글이 바뀔 때마다 다시 그린다).
  const frame = useRef(0);
  const pending = useRef<{id: string; position: {x: number; y: number}} | null>(null);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const draft = (id: string, position: {x: number; y: number} | null) => {
    if (!onDraft) return;
    if (position === null) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      pending.current = null;
      onDraft(id, null);
      return;
    }
    pending.current = {id, position};
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const next = pending.current;
      pending.current = null;
      if (next) onDraft(next.id, next.position);
    });
  };

  // Esc 로 끌기를 물린다.
  useEffect(() => {
    if (!drag?.moved) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      draft(drag.id, null);
      setDrag(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // draft 는 렌더마다 새로 만들어지지만 쓰는 값(onDraft · ref)은 같다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.moved, drag?.id]);

  const start = (
    e: PointerEvent<HTMLButtonElement>,
    cue: AssCue,
    anchor: {x: number; y: number}
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (cue.id !== selectedId) {
      onSelect?.(cue.id);
      return;
    }
    if (readOnly) return;
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({
      id: cue.id,
      pointerX: e.clientX,
      pointerY: e.clientY,
      origin: anchor,
      box: {width: rect?.width ?? 0, height: rect?.height ?? 0},
      current: anchor,
      moved: false,
    });
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const pixels = {x: e.clientX - drag.pointerX, y: e.clientY - drag.pointerY};
    if (!drag.moved && Math.hypot(pixels.x, pixels.y) < DRAG_THRESHOLD_PX) return;
    const delta = boxDeltaToDocument(
      e.shiftKey ? lockAxis(pixels) : pixels,
      drag.box,
      playRes
    );
    const current = rounded({x: drag.origin.x + delta.x, y: drag.origin.y + delta.y});
    setDrag({...drag, current, moved: true});
    draft(drag.id, current);
  };

  const end = () => {
    if (!drag) return;
    setDrag(null);
    if (!drag.moved) return;
    draft(drag.id, null);
    if (drag.current.x !== drag.origin.x || drag.current.y !== drag.origin.y) {
      onMove?.(drag.id, drag.current);
    }
  };

  const nudge = (
    e: KeyboardEvent<HTMLButtonElement>,
    cue: AssCue,
    anchor: {x: number; y: number}
  ) => {
    const step = e.shiftKey ? 10 : 1;
    const delta =
      e.key === 'ArrowLeft'
        ? {x: -step, y: 0}
        : e.key === 'ArrowRight'
          ? {x: step, y: 0}
          : e.key === 'ArrowUp'
            ? {x: 0, y: -step}
            : e.key === 'ArrowDown'
              ? {x: 0, y: step}
              : null;
    if (!delta) return;
    // 목록 이동 · 재생 탐색에 넘기지 않는다.
    e.preventDefault();
    e.stopPropagation();
    if (readOnly || cue.id !== selectedId) return;
    onMove?.(cue.id, rounded({x: anchor.x + delta.x, y: anchor.y + delta.y}));
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10"
      data-testid="cue-anchors"
    >
      {cues.map(cue => {
        const style = styles.find(item => item.Name === cue.style);
        const anchor = cueAnchor(cue, style, playRes);
        const at = drag?.id === cue.id && drag.moved ? drag.current : anchor;
        const fraction = documentToFraction(at, playRes);
        const selected = cue.id === selectedId;
        const locked = anchor.moving;
        return (
          <button
            key={cue.id}
            type="button"
            className={cn(
              'pointer-events-auto absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 shadow',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
              selected
                ? 'border-white bg-primary'
                : 'border-white bg-transparent hover:bg-white/40',
              selected && !locked && !readOnly && 'cursor-move',
              locked && 'border-dashed opacity-70'
            )}
            style={{left: `${fraction.x * 100}%`, top: `${fraction.y * 100}%`}}
            aria-label={`${t.anchor}: ${visibleText(cue.text)}${locked ? ` (${t.moving})` : ''}`}
            aria-pressed={selected}
            aria-disabled={locked || undefined}
            onPointerDown={e =>
              locked && selected ? e.stopPropagation() : start(e, cue, anchor)
            }
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => {
              if (drag?.moved) draft(drag.id, null);
              setDrag(null);
            }}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => {
              if (!locked) nudge(e, cue, anchor);
            }}
            data-testid="cue-anchor"
            data-cue-id={cue.id}
            data-selected={selected || undefined}
            data-locked={locked || undefined}
            data-x={at.x}
            data-y={at.y}
          />
        );
      })}
    </div>
  );
}
