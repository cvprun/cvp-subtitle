import type {ReactNode} from 'react';

import {CornerDownLeft} from 'lucide-react';

import {InspectorField, InspectorSection} from '@/components/Inspector';
import {formatAssTime, parseAssTimeInput} from '@/lib/convert';
import {CPS_DANGER, CPS_WARN, cpsLevel, cueCpsRounded, displayLength} from '@/lib/cps';
import type {AssCue, AssStyle} from '@/lib/document';
import {MIN_CUE_SECONDS} from '@/lib/timeline';
import {Button} from '@/ui/button';
import {Checkbox} from '@/ui/checkbox';
import {cn} from '@/ui/cn';
import {Input} from '@/ui/input';
import NumberInput from '@/ui/NumberInput';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';

export interface CueInspectorLabels {
  time: string;
  start: string;
  end: string;
  duration: string;
  toPlayhead: string;
  style: string;
  reading: string;
  characters: string;
  cps: string;
  readingHint: string;
  advanced: string;
  comment: string;
  layer: string;
  actor: string;
  effect: string;
  marginL: string;
  marginR: string;
  marginV: string;
}

const DEFAULT_LABELS: CueInspectorLabels = {
  time: 'Time',
  start: 'Start',
  end: 'End',
  duration: 'Duration',
  toPlayhead: 'Set to playhead',
  style: 'Style',
  reading: 'Reading speed',
  characters: 'chars',
  cps: 'CPS',
  readingHint: 'Below 15 CPS reads comfortably.',
  advanced: 'Advanced',
  comment: 'Comment (not drawn)',
  layer: 'Layer',
  actor: 'Actor',
  effect: 'Effect',
  marginL: 'Left',
  marginR: 'Right',
  marginV: 'Vertical',
};

export interface CueInspectorProps {
  cue: AssCue;
  styles?: AssStyle[];
  /** 재생 위치(초). "재생 위치로" 단추가 쓴다. */
  currentTime?: number;
  labels?: Partial<CueInspectorLabels>;
  readOnly?: boolean;
  onChange?: (patch: Partial<Omit<AssCue, 'id'>>) => void;
  /** 스타일 선택 옆에 덧붙일 것(스타일 편집 단추 등). */
  styleAction?: ReactNode;
}

/** 읽기 속도 막대의 오른쪽 끝(CPS). */
const CPS_SCALE = 25;

const CPS_BAR: Record<ReturnType<typeof cpsLevel>, string> = {
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  danger: 'bg-destructive',
};

/** 마진·레이어는 0 이상 정수다. 읽을 수 없는 입력은 0 으로 떨어뜨린다. */
function toWhole(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

/** 시간 입력 — 확정(blur/Enter) 시점에만 반영하고, 형식이 어긋나면 되돌린다. */
function TimeField({
  id,
  value,
  label,
  testId,
  disabled,
  onCommit,
}: {
  id: string;
  value: number;
  label: string;
  testId: string;
  disabled?: boolean;
  onCommit: (seconds: number) => void;
}) {
  return (
    <Input
      id={id}
      key={value}
      defaultValue={formatAssTime(value * 1000)}
      aria-label={label}
      disabled={disabled}
      data-testid={testId}
      className="h-8 px-2 font-mono text-xs"
      onBlur={e => {
        const parsed = parseAssTimeInput(e.target.value);
        if (parsed === null) {
          e.target.value = formatAssTime(value * 1000);
          return;
        }
        if (parsed !== value) onCommit(parsed);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

/** 재생 위치를 시작 · 끝에 찍는 단추. 단축키를 함께 보인다. */
function StampButton({
  label,
  shortcut,
  testId,
  disabled,
  onClick,
}: {
  label: string;
  shortcut: string;
  testId: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-6 justify-start gap-1 px-1.5 text-[11px] text-muted-foreground"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
      {label}
      <kbd className="ml-auto rounded border px-1 font-mono text-[10px]">
        {shortcut}
      </kbd>
    </Button>
  );
}

/**
 * 자막 한 줄의 속성. 처음 보이는 것은 시간 · 스타일 · 읽기 속도뿐이고, 덜 쓰는 필드(레이어 · 화자 · 이펙트 ·
 * 여백 · 주석)는 "고급" 에 접어 둔다. 글은 목록의 펼친 줄에서 고친다.
 */
export default function CueInspector({
  cue,
  styles = [],
  currentTime = 0,
  labels,
  readOnly = false,
  onChange,
  styleAction,
}: CueInspectorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const duration = Math.max(0, cue.end - cue.start);
  const cps = cueCpsRounded(cue);
  const level = cpsLevel(cps);
  const id = (name: string) => `cue-inspector-${name}`;

  return (
    <div data-testid="cue-inspector">
      <InspectorSection title={t.time} testId="cue-inspector-time">
        <div className="grid grid-cols-2 gap-2">
          <InspectorField label={t.start} htmlFor={id('start')}>
            <TimeField
              id={id('start')}
              value={cue.start}
              label={t.start}
              testId="cue-start"
              disabled={readOnly}
              onCommit={seconds =>
                // 시작이 끝을 넘어서면 길이 0 이 되지 않게 끝도 민다.
                onChange?.({start: seconds, end: Math.max(cue.end, seconds)})
              }
            />
            <StampButton
              label={t.toPlayhead}
              shortcut="["
              testId="cue-start-to-playhead"
              disabled={readOnly}
              onClick={() =>
                onChange?.({start: currentTime, end: Math.max(cue.end, currentTime)})
              }
            />
          </InspectorField>
          <InspectorField label={t.end} htmlFor={id('end')}>
            <TimeField
              id={id('end')}
              value={cue.end}
              label={t.end}
              testId="cue-end"
              disabled={readOnly}
              onCommit={seconds =>
                onChange?.({end: seconds, start: Math.min(cue.start, seconds)})
              }
            />
            <StampButton
              label={t.toPlayhead}
              shortcut="]"
              testId="cue-end-to-playhead"
              disabled={readOnly}
              onClick={() =>
                onChange?.({end: currentTime, start: Math.min(cue.start, currentTime)})
              }
            />
          </InspectorField>
          <InspectorField label={t.duration} htmlFor={id('duration')}>
            <TimeField
              id={id('duration')}
              value={duration}
              label={t.duration}
              testId="cue-duration"
              disabled={readOnly}
              // 길이를 고치면 시작은 그대로 두고 끝을 옮긴다 — 자막을 맞출 때 움직이는 쪽은 언제나 끝이다.
              onCommit={seconds =>
                onChange?.({end: cue.start + Math.max(MIN_CUE_SECONDS, seconds)})
              }
            />
          </InspectorField>
        </div>
      </InspectorSection>

      <InspectorSection title={t.style} testId="cue-inspector-style">
        <div className="flex items-center gap-1">
          <Select
            value={cue.style}
            disabled={readOnly}
            onValueChange={value => onChange?.({style: value})}
          >
            <SelectTrigger
              className="h-8 flex-1"
              aria-label={t.style}
              data-testid="cue-style"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {styles.map(style => (
                <SelectItem key={style.Name} value={style.Name}>
                  {style.Name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {styleAction}
        </div>
      </InspectorSection>

      <InspectorSection title={t.reading} testId="cue-inspector-reading">
        <div className="flex items-baseline justify-between text-xs tabular-nums">
          <span data-testid="cue-inspector-chars">
            {displayLength(cue.text)} {t.characters}
          </span>
          <span
            className={cn(
              level === 'warn' && 'text-amber-700 dark:text-amber-300',
              level === 'danger' && 'text-destructive'
            )}
            data-testid="cue-inspector-cps"
            data-cps-level={level}
          >
            {cps === null ? '—' : `${cps} ${t.cps}`}
          </span>
        </div>
        <div
          className="relative mt-1.5 h-1.5 rounded-full bg-muted"
          role="meter"
          aria-label={t.reading}
          aria-valuemin={0}
          aria-valuemax={CPS_SCALE}
          aria-valuenow={cps ?? 0}
        >
          <div
            className={cn('h-full rounded-full', CPS_BAR[level])}
            style={{width: `${Math.min(100, ((cps ?? 0) / CPS_SCALE) * 100)}%`}}
          />
          {[CPS_WARN, CPS_DANGER].map(mark => (
            <span
              key={mark}
              aria-hidden="true"
              className="absolute -top-0.5 h-2.5 w-px bg-foreground/40"
              style={{left: `${(mark / CPS_SCALE) * 100}%`}}
            />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">{t.readingHint}</p>
      </InspectorSection>

      <InspectorSection title={t.advanced} collapsible testId="cue-advanced">
        <div className="grid gap-2">
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={cue.kind === 'comment'}
              disabled={readOnly}
              aria-label={t.comment}
              data-testid="cue-comment"
              onCheckedChange={checked =>
                onChange?.({kind: checked ? 'comment' : 'dialogue'})
              }
            />
            {t.comment}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <InspectorField label={t.layer} htmlFor={id('layer')}>
              <NumberInput
                id={id('layer')}
                spinnerSize="sm"
                min={0}
                step={1}
                value={cue.layer}
                disabled={readOnly}
                aria-label={t.layer}
                className="h-8"
                data-testid="cue-layer"
                onChange={e => onChange?.({layer: toWhole(e.target.value)})}
              />
            </InspectorField>
            <InspectorField label={t.actor} htmlFor={id('actor')}>
              <Input
                id={id('actor')}
                value={cue.name}
                disabled={readOnly}
                aria-label={t.actor}
                data-testid="cue-actor"
                className="h-8 text-xs"
                onChange={e => onChange?.({name: e.target.value})}
              />
            </InspectorField>
          </div>
          <InspectorField label={t.effect} htmlFor={id('effect')}>
            <Input
              id={id('effect')}
              key={cue.id}
              defaultValue={cue.effect?.name ?? ''}
              disabled={readOnly}
              aria-label={t.effect}
              data-testid="cue-effect"
              className="h-8 text-xs"
              onBlur={e => {
                const next = e.target.value.trim();
                // 이름이 그대로면 손대지 않는다 — banner/scroll 이펙트의 파라미터를 이름만 다시 적는 것으로 지워
                // 버리면 안 된다.
                if (next === (cue.effect?.name ?? '')) return;
                onChange?.({effect: next ? {name: next} : undefined});
              }}
            />
          </InspectorField>
          <div className="grid grid-cols-3 gap-2">
            {(['marginL', 'marginR', 'marginV'] as const).map(key => (
              <InspectorField key={key} label={t[key]} htmlFor={id(key)}>
                <NumberInput
                  id={id(key)}
                  spinnerSize="sm"
                  min={0}
                  step={1}
                  value={cue[key]}
                  disabled={readOnly}
                  aria-label={t[key]}
                  className="h-8"
                  data-testid={`cue-${key}`}
                  onChange={e => onChange?.({[key]: toWhole(e.target.value)})}
                />
              </InspectorField>
            ))}
          </div>
        </div>
      </InspectorSection>
    </div>
  );
}
