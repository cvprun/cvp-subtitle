import {Trash2, X} from 'lucide-react';

import {InspectorField, InspectorSection} from '@/components/Inspector';
import {formatAssTime} from '@/lib/convert';
import type {ShapeKind, ShapeTrack} from '@/lib/shapes';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import Hint from '@/ui/Hint';
import {Input} from '@/ui/input';
import NumberInput from '@/ui/NumberInput';

export interface ShapeInspectorLabels {
  shape: string;
  name: string;
  kind: string;
  color: string;
  opacity: string;
  width: string;
  keyframes: string;
  keyframe: string;
  removeKeyframe: string;
  advanced: string;
  step: string;
  deleteTrack: string;
  kinds: Record<ShapeKind, string>;
}

const DEFAULT_LABELS: ShapeInspectorLabels = {
  shape: 'Shape',
  name: 'Name',
  kind: 'Kind',
  color: 'Colour',
  opacity: 'Opacity',
  width: 'Width',
  keyframes: 'Keyframes',
  keyframe: 'Key at playhead',
  removeKeyframe: 'Remove keyframe',
  advanced: 'Advanced',
  step: 'Step (ms)',
  deleteTrack: 'Delete shape',
  kinds: {
    rectangle: 'Rectangle',
    circle: 'Circle',
    line: 'Line',
    polyline: 'Polyline',
    polygon: 'Polygon',
    point: 'Point',
  },
};

export interface ShapeInspectorProps {
  track: ShapeTrack;
  currentTime?: number;
  labels?: Partial<ShapeInspectorLabels>;
  readOnly?: boolean;
  onChange?: (patch: Partial<Omit<ShapeTrack, 'id'>>) => void;
  onPutKeyframe?: () => void;
  onRemoveKeyframe?: (time: number) => void;
  onSeek?: (seconds: number) => void;
  onDelete?: () => void;
}

/** 같은 키프레임으로 보는 거리(초). */
const SAME_TIME = 0.001;

/**
 * 도형 트랙 하나의 속성: 모양(이름 · 종류 · 색 · 투명도 · 두께), 키프레임 목록, 접힌 "고급"(보간 간격), 도형 삭제.
 * 키프레임은 몇 개든 잘리지 않고 세로로 늘어선다(패널이 스크롤한다).
 */
export default function ShapeInspector({
  track,
  currentTime = 0,
  labels,
  readOnly = false,
  onChange,
  onPutKeyframe,
  onRemoveKeyframe,
  onSeek,
  onDelete,
}: ShapeInspectorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const id = (name: string) => `shape-inspector-${name}`;

  return (
    <div data-testid="shape-inspector">
      <InspectorSection title={t.shape}>
        <div className="grid gap-2">
          <InspectorField label={t.name} htmlFor={id('name')}>
            <Input
              id={id('name')}
              value={track.name}
              disabled={readOnly}
              className="h-8 text-xs"
              data-testid="shape-name"
              onChange={e => onChange?.({name: e.target.value})}
            />
          </InspectorField>
          <p className="text-xs text-muted-foreground" data-testid="shape-kind">
            {t.kind}: {t.kinds[track.kind]}
          </p>
          <div className="grid grid-cols-[auto_1fr_1fr] items-end gap-2">
            <InspectorField label={t.color} htmlFor={id('color')}>
              <input
                id={id('color')}
                type="color"
                value={track.color}
                disabled={readOnly}
                data-testid="shape-color"
                className="h-8 w-10 cursor-pointer rounded border bg-transparent"
                onChange={e => onChange?.({color: e.target.value})}
              />
            </InspectorField>
            <InspectorField label={t.opacity} htmlFor={id('opacity')}>
              <NumberInput
                id={id('opacity')}
                spinnerSize="sm"
                min={0}
                max={1}
                step={0.05}
                value={track.opacity}
                disabled={readOnly}
                className="h-8"
                data-testid="shape-opacity"
                onChange={e => {
                  const value = Number(e.target.value);
                  if (Number.isFinite(value)) {
                    onChange?.({opacity: Math.max(0, Math.min(1, value))});
                  }
                }}
              />
            </InspectorField>
            <InspectorField label={t.width} htmlFor={id('width')}>
              <NumberInput
                id={id('width')}
                spinnerSize="sm"
                min={1}
                value={track.strokeWidth}
                disabled={readOnly}
                className="h-8"
                data-testid="shape-width"
                onChange={e => onChange?.({strokeWidth: Number(e.target.value)})}
              />
            </InspectorField>
          </div>
        </div>
      </InspectorSection>

      <InspectorSection title={`${t.keyframes} (${track.keyframes.length})`}>
        <ul className="grid gap-0.5" data-testid="shape-keyframes">
          {track.keyframes.map(frame => {
            const current = Math.abs(frame.time - currentTime) < SAME_TIME;
            const label = formatAssTime(frame.time * 1000);
            return (
              <li
                key={frame.time}
                className={cn(
                  'flex items-center gap-1 rounded',
                  current && 'bg-primary/10'
                )}
                data-testid="shape-keyframe-row"
                data-current={current || undefined}
              >
                <button
                  type="button"
                  className="flex flex-1 items-center gap-2 px-1.5 py-1 text-left font-mono text-xs hover:underline"
                  onClick={() => onSeek?.(frame.time)}
                >
                  <span className="text-[10px] text-primary" aria-hidden="true">
                    ◆
                  </span>
                  {label}
                </button>
                <Hint label={t.removeKeyframe}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 hover:text-destructive"
                    // 마지막 하나는 지울 수 없다(트랙이 모양을 잃는다).
                    disabled={readOnly || track.keyframes.length <= 1}
                    aria-label={`${t.removeKeyframe} ${label}`}
                    onClick={() => onRemoveKeyframe?.(frame.time)}
                    data-testid="shape-remove-keyframe"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Hint>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2 h-7 w-full"
          disabled={readOnly}
          onClick={onPutKeyframe}
          data-testid="shape-put-keyframe"
        >
          {t.keyframe}
        </Button>
      </InspectorSection>

      <InspectorSection title={t.advanced} collapsible testId="shape-advanced">
        <InspectorField label={t.step} htmlFor={id('step')}>
          <NumberInput
            id={id('step')}
            spinnerSize="sm"
            min={10}
            step={10}
            value={track.stepMs}
            disabled={readOnly}
            className="h-8"
            data-testid="shape-step"
            onChange={e => onChange?.({stepMs: Number(e.target.value)})}
          />
        </InspectorField>
      </InspectorSection>

      <div className="px-3 py-2.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={readOnly}
          onClick={onDelete}
          data-testid="shape-delete-track"
        >
          <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {t.deleteTrack}
        </Button>
      </div>
    </div>
  );
}
