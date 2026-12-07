import {useState} from 'react';

import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {parseAssTimeInput} from '@/lib/convert';
import {cn} from '@/ui/cn';

export interface ShiftTimesLabels {
  title: string;
  description: string;
  amount: string;
  amountHint: string;
  invalid: string;
  direction: string;
  forward: string;
  backward: string;
  scope: string;
  scopeAll: string;
  scopeSelected: string;
  field: string;
  fieldBoth: string;
  fieldStart: string;
  fieldEnd: string;
  apply: string;
  cancel: string;
  noSelection: string;
}

const DEFAULT_LABELS: ShiftTimesLabels = {
  title: 'Shift times',
  description: 'Move cue timings forward or backward.',
  amount: 'By',
  amountHint: 'H:MM:SS.CC',
  invalid: 'Enter a time like 0:00:02.50.',
  direction: 'Direction',
  forward: 'Forward',
  backward: 'Backward',
  scope: 'Apply to',
  scopeAll: 'All rows',
  scopeSelected: 'Selected rows',
  field: 'Times',
  fieldBoth: 'Start and end',
  fieldStart: 'Start only',
  fieldEnd: 'End only',
  apply: 'Shift',
  cancel: 'Cancel',
  noSelection: 'Nothing is selected.',
};

export type ShiftScope = 'all' | 'selected';
export type ShiftField = 'both' | 'start' | 'end';

export interface ShiftTimesDialogProps {
  open?: boolean;
  /** 지금 골라 둔 줄 수. 0 이면 "선택된 행" 대상을 고를 수 없다. */
  selectionCount?: number;
  labels?: Partial<ShiftTimesLabels>;
  onOpenChange?: (open: boolean) => void;
  /** 양수 초 = 뒤로, 음수 초 = 앞으로. */
  onApply?: (deltaSeconds: number, scope: ShiftScope, field: ShiftField) => void;
}

/** 라디오 대신 쓰는 작은 세그먼트 버튼 — 선택지가 두셋뿐이라 목록이 과하다. */
function Segmented<T extends string>({
  value,
  options,
  testId,
  onChange,
}: {
  value: T;
  options: {value: T; label: string; disabled?: boolean}[];
  testId: string;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-md border p-0.5" data-testid={testId}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          disabled={option.disabled}
          aria-pressed={value === option.value}
          data-testid={`${testId}-${option.value}`}
          className={cn(
            'flex-1 rounded px-2 py-1 text-xs transition-colors disabled:opacity-50',
            value === option.value ? 'bg-accent font-medium' : 'hover:bg-accent/50'
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Aegisub 의 Shift Times.
 *
 * 자막 전체가 몇 초씩 밀렸을 때 한 번에 맞춘다. 대상·방향·건드릴 끝을 따로 고를
 * 수 있어야 "앞부분만 당기기" 같은 실제 작업이 된다.
 */
export default function ShiftTimesDialog({
  open = false,
  selectionCount = 0,
  labels,
  onOpenChange,
  onApply,
}: ShiftTimesDialogProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [amount, setAmount] = useState('0:00:01.00');
  const [forward, setForward] = useState(true);
  const [requestedScope, setScope] = useState<ShiftScope>('all');
  const [field, setField] = useState<ShiftField>('both');

  // 선택이 사라지면 "선택한 행" 대상은 가리킬 곳이 없다. 상태를 되돌리는 대신
  // 읽을 때 접는다 — 다시 고르면 사용자가 눌러 둔 대상이 그대로 살아난다.
  const scope: ShiftScope = selectionCount === 0 ? 'all' : requestedScope;
  const seconds = parseAssTimeInput(amount);
  const valid = seconds !== null && seconds > 0;

  const apply = () => {
    if (seconds === null || seconds <= 0) return;
    onApply?.(forward ? seconds : -seconds, scope, field);
    onOpenChange?.(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="shift-times-dialog">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="shift-amount">
              {t.amount}
            </Label>
            <Input
              id="shift-amount"
              value={amount}
              placeholder={t.amountHint}
              aria-label={t.amount}
              data-testid="shift-amount"
              className="font-mono"
              onChange={e => setAmount(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && valid) apply();
              }}
            />
            {!valid && (
              <p className="text-xs text-destructive" data-testid="shift-invalid">
                {t.invalid}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Label className="text-xs">{t.direction}</Label>
            <Segmented
              value={forward ? 'forward' : 'backward'}
              testId="shift-direction"
              options={[
                {value: 'forward', label: t.forward},
                {value: 'backward', label: t.backward},
              ]}
              onChange={value => setForward(value === 'forward')}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">{t.scope}</Label>
            <Segmented
              value={scope}
              testId="shift-scope"
              options={[
                {value: 'all', label: t.scopeAll},
                {
                  value: 'selected',
                  label: `${t.scopeSelected}${selectionCount > 0 ? ` (${selectionCount})` : ''}`,
                  disabled: selectionCount === 0,
                },
              ]}
              onChange={setScope}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">{t.field}</Label>
            <Segmented
              value={field}
              testId="shift-field"
              options={[
                {value: 'both', label: t.fieldBoth},
                {value: 'start', label: t.fieldStart},
                {value: 'end', label: t.fieldEnd},
              ]}
              onChange={setField}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange?.(false)}>
            {t.cancel}
          </Button>
          <Button
            type="button"
            disabled={!valid}
            onClick={apply}
            data-testid="shift-apply"
          >
            {t.apply}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
