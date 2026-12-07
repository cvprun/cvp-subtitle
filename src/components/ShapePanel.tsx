import {Trash2} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {formatAssTime} from '@/lib/convert';
import {trackSpan} from '@/lib/shapes';
import type {ShapeKind, ShapeTrack} from '@/lib/shapes';
import {cn} from '@/ui/cn';

export interface ShapePanelLabels {
  keyframe: string;
  removeKeyframe: string;
  deleteTrack: string;
  color: string;
  width: string;
  step: string;
  hint: string;
  empty: string;
}

const DEFAULT_LABELS: ShapePanelLabels = {
  keyframe: 'Key at playhead',
  removeKeyframe: 'Remove key at playhead',
  deleteTrack: 'Delete shape',
  color: 'Colour',
  width: 'Width',
  step: 'Step (ms)',
  hint: 'Click to place points, double-click to finish. Drag for box, line and circle.',
  empty: 'No shapes yet.',
};

export interface ShapePanelProps {
  tracks: ShapeTrack[];
  selectedId?: string | null;
  tool?: ShapeKind | null;
  currentTime?: number;
  labels?: Partial<ShapePanelLabels>;
  readOnly?: boolean;
  onSelect?: (id: string | null) => void;
  onTrackChange?: (id: string, patch: Partial<Omit<ShapeTrack, 'id'>>) => void;
  onDeleteTrack?: (id: string) => void;
  onPutKeyframe?: (id: string) => void;
  onRemoveKeyframe?: (id: string) => void;
  onSeek?: (seconds: number) => void;
}

/**
 * 도형 트랙 목록 + 선택된 트랙의 속성·키프레임.
 *
 * **높이가 고정된 자리에 놓인다**(호출자가 고정 높이 + 내부 스크롤로 감싼다).
 * 여기 내용이 늘고 줄 때마다 미리보기가 커졌다 작아졌다 하던 것이 개편 전의
 * 문제였다. 도구 팔레트는 미리보기 왼쪽의 `ShapeTools` 로 떨어져 나갔다.
 */
export default function ShapePanel({
  tracks,
  selectedId = null,
  tool = null,
  currentTime = 0,
  labels,
  readOnly = false,
  onSelect,
  onTrackChange,
  onDeleteTrack,
  onPutKeyframe,
  onRemoveKeyframe,
  onSeek,
}: ShapePanelProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const selected = tracks.find(track => track.id === selectedId) ?? null;
  const hasKeyAtPlayhead =
    selected?.keyframes.some(frame => Math.abs(frame.time - currentTime) < 0.001) ??
    false;

  return (
    <div className="space-y-2 p-2" data-testid="shape-panel">
      {tool && (
        <p className="text-xs text-muted-foreground" data-testid="shape-hint">
          {t.hint}
        </p>
      )}

      {tracks.length === 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="shape-empty">
          {t.empty}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {tracks.map(track => {
            const span = trackSpan(track);
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelect?.(track.id)}
                data-testid="shape-track"
                data-selected={track.id === selectedId || undefined}
                className={cn(
                  'flex items-center gap-1.5 rounded border px-2 py-1 text-xs',
                  track.id === selectedId
                    ? 'border-primary bg-accent'
                    : 'hover:bg-accent'
                )}
              >
                <span
                  className="h-3 w-3 rounded-sm"
                  style={{backgroundColor: track.color}}
                  aria-hidden="true"
                />
                {track.name}
                {span && (
                  <span className="text-muted-foreground">
                    {formatAssTime(span.start * 1000).replace(/^0:/, '')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="flex flex-wrap items-center gap-2 border-t pt-2">
          <input
            type="color"
            value={selected.color}
            disabled={readOnly}
            aria-label={t.color}
            data-testid="shape-color"
            className="h-7 w-9 cursor-pointer rounded border bg-transparent"
            onChange={e => onTrackChange?.(selected.id, {color: e.target.value})}
          />
          <label className="flex items-center gap-1 text-xs">
            {t.width}
            <NumberInput
              spinnerSize="sm"
              wrapperClassName="w-16"
              min={1}
              disabled={readOnly}
              value={selected.strokeWidth}
              aria-label={t.width}
              data-testid="shape-width"
              className="h-7"
              onChange={e =>
                onTrackChange?.(selected.id, {strokeWidth: Number(e.target.value)})
              }
            />
          </label>
          <label className="flex items-center gap-1 text-xs">
            {t.step}
            <NumberInput
              spinnerSize="sm"
              wrapperClassName="w-20"
              min={10}
              step={10}
              disabled={readOnly}
              value={selected.stepMs}
              aria-label={t.step}
              data-testid="shape-step"
              className="h-7"
              onChange={e =>
                onTrackChange?.(selected.id, {stepMs: Number(e.target.value)})
              }
            />
          </label>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7"
            disabled={readOnly}
            data-testid="shape-put-keyframe"
            onClick={() => onPutKeyframe?.(selected.id)}
          >
            {t.keyframe}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7"
            disabled={readOnly || !hasKeyAtPlayhead}
            data-testid="shape-remove-keyframe"
            onClick={() => onRemoveKeyframe?.(selected.id)}
          >
            {t.removeKeyframe}
          </Button>
          <Hint label={t.deleteTrack}>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="ml-auto h-7 w-7 hover:text-destructive"
              disabled={readOnly}
              aria-label={t.deleteTrack}
              data-testid="shape-delete-track"
              onClick={() => onDeleteTrack?.(selected.id)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Hint>

          <div className="flex w-full flex-wrap gap-1" data-testid="shape-keyframes">
            {selected.keyframes.map(frame => (
              <button
                key={frame.time}
                type="button"
                onClick={() => onSeek?.(frame.time)}
                data-testid="shape-keyframe"
                data-current={Math.abs(frame.time - currentTime) < 0.001 || undefined}
                className={cn(
                  'rounded border px-1.5 py-0.5 font-mono text-[11px]',
                  Math.abs(frame.time - currentTime) < 0.001
                    ? 'border-primary bg-primary/20'
                    : 'hover:bg-accent'
                )}
              >
                {formatAssTime(frame.time * 1000).replace(/^0:/, '')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
