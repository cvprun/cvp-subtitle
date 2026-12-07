import {useState} from 'react';

import {MessageSquareOff, Trash2} from 'lucide-react';

import {InspectorField, InspectorSection} from '@/components/Inspector';
import type {AssCueKind, AssStyle} from '@/lib/document';
import {Button} from '@/ui/button';
import NumberInput from '@/ui/NumberInput';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';

export interface MultiInspectorLabels {
  selected: string;
  style: string;
  layer: string;
  apply: string;
  shift: string;
  shiftSeconds: string;
  shiftBoth: string;
  shiftStart: string;
  shiftEnd: string;
  makeComment: string;
  makeDialogue: string;
  delete: string;
}

const DEFAULT_LABELS: MultiInspectorLabels = {
  selected: 'rows selected',
  style: 'Style',
  layer: 'Layer',
  apply: 'Apply',
  shift: 'Shift times',
  shiftSeconds: 'Seconds (negative moves earlier)',
  shiftBoth: 'Start and end',
  shiftStart: 'Start only',
  shiftEnd: 'End only',
  makeComment: 'Make comments',
  makeDialogue: 'Make dialogue',
  delete: 'Delete rows',
};

export type MultiShiftTarget = 'both' | 'start' | 'end';

export interface MultiInspectorProps {
  count: number;
  styles?: AssStyle[];
  /** 고른 줄이 모두 같은 스타일이면 그 이름. */
  commonStyle?: string | null;
  /** 고른 줄이 모두 주석이다. */
  allCommented?: boolean;
  labels?: Partial<MultiInspectorLabels>;
  readOnly?: boolean;
  onBulkPatch?: (patch: {style?: string; layer?: number}) => void;
  onShift?: (deltaSeconds: number, target: MultiShiftTarget) => void;
  onSetKind?: (kind: AssCueKind) => void;
  onDelete?: () => void;
}

/** 여러 줄을 골랐을 때의 속성: 고른 줄 모두에 한 번에 적용한다(되돌리기 한 걸음). */
export default function MultiInspector({
  count,
  styles = [],
  commonStyle = null,
  allCommented = false,
  labels,
  readOnly = false,
  onBulkPatch,
  onShift,
  onSetKind,
  onDelete,
}: MultiInspectorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [layer, setLayer] = useState('0');
  const [seconds, setSeconds] = useState('');
  const [target, setTarget] = useState<MultiShiftTarget>('both');
  const delta = Number(seconds);
  const canShift = seconds.trim() !== '' && Number.isFinite(delta) && delta !== 0;

  return (
    <div data-testid="multi-inspector">
      <p className="border-b px-3 py-2.5 text-sm font-medium" data-testid="multi-count">
        {count} {t.selected}
      </p>

      <InspectorSection title={t.style}>
        <Select
          value={commonStyle ?? ''}
          disabled={readOnly}
          onValueChange={value => onBulkPatch?.({style: value})}
        >
          <SelectTrigger className="h-8" aria-label={t.style} data-testid="multi-style">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {styles.map(style => (
              <SelectItem key={style.Name} value={style.Name}>
                {style.Name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </InspectorSection>

      <InspectorSection title={t.layer}>
        <div className="flex items-center gap-2">
          <NumberInput
            spinnerSize="sm"
            wrapperClassName="flex-1"
            min={0}
            step={1}
            value={layer}
            disabled={readOnly}
            aria-label={t.layer}
            className="h-8"
            data-testid="multi-layer"
            onChange={e => setLayer(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={readOnly}
            onClick={() =>
              onBulkPatch?.({layer: Math.max(0, Math.round(Number(layer) || 0))})
            }
            data-testid="multi-layer-apply"
          >
            {t.apply}
          </Button>
        </div>
      </InspectorSection>

      <InspectorSection title={t.shift}>
        <div className="grid gap-2">
          <InspectorField label={t.shiftSeconds} htmlFor="multi-shift-seconds">
            <NumberInput
              id="multi-shift-seconds"
              spinnerSize="sm"
              step={0.1}
              value={seconds}
              disabled={readOnly}
              className="h-8"
              data-testid="multi-shift-seconds"
              onChange={e => setSeconds(e.target.value)}
            />
          </InspectorField>
          <div className="flex items-center gap-2">
            <Select
              value={target}
              disabled={readOnly}
              onValueChange={value => setTarget(value as MultiShiftTarget)}
            >
              <SelectTrigger
                className="h-8 flex-1"
                aria-label={t.shift}
                data-testid="multi-shift-target"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="both">{t.shiftBoth}</SelectItem>
                <SelectItem value="start">{t.shiftStart}</SelectItem>
                <SelectItem value="end">{t.shiftEnd}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={readOnly || !canShift}
              onClick={() => onShift?.(delta, target)}
              data-testid="multi-shift-apply"
            >
              {t.apply}
            </Button>
          </div>
        </div>
      </InspectorSection>

      <div className="flex flex-wrap gap-2 px-3 py-2.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={readOnly}
          onClick={() => onSetKind?.(allCommented ? 'dialogue' : 'comment')}
          data-testid="multi-comment"
        >
          <MessageSquareOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {allCommented ? t.makeDialogue : t.makeComment}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={readOnly}
          onClick={onDelete}
          data-testid="multi-delete"
        >
          <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {t.delete}
        </Button>
      </div>
    </div>
  );
}
