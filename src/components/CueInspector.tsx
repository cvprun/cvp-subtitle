import type {ReactNode} from 'react';

import {CornerDownLeft} from 'lucide-react';

import {InspectorField, InspectorSection} from '@/components/Inspector';
import {formatAssTime, parseAssTimeInput} from '@/lib/convert';
import {CPS_DANGER, CPS_WARN, cpsLevel, cueCpsRounded, displayLength} from '@/lib/cps';
import type {AssCue, AssStyle} from '@/lib/document';
import {
  anchorPosition,
  readLineTags,
  setAlignmentTag,
  setFadeTag,
  setPositionTag,
} from '@/lib/tags';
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
  position: string;
  alignment: string;
  positionX: string;
  positionY: string;
  lineOnly: string;
  fromStyle: string;
  useStyle: string;
  moveLocked: string;
  fade: string;
  fadeIn: string;
  fadeOut: string;
  fadeComplex: string;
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
  position: 'Position',
  alignment: 'Alignment',
  positionX: 'X',
  positionY: 'Y',
  lineOnly: 'This line only',
  fromStyle: 'From the style',
  useStyle: 'Use the style',
  moveLocked: 'This line moves with \\move; edit it in the text.',
  fade: 'Fade',
  fadeIn: 'In (ms)',
  fadeOut: 'Out (ms)',
  fadeComplex: 'This line uses the seven-value \\fade; edit it in the text.',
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
  /** 문서 좌표계(PlayResX · PlayResY). `\pos` 가 없을 때 X · Y 칸의 자리표시를 정한다. */
  playRes?: {width: number; height: number};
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

/** 정렬 격자의 배치: 위 줄이 7 8 9, 아래 줄이 1 2 3(숫자 키패드와 같다). */
const ALIGNMENT_GRID = [7, 8, 9, 4, 5, 6, 1, 2, 3] as const;

/** 스타일 값(문자열)을 숫자로. 읽지 못하면 `fallback`. */
function styleNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * 숫자 입력 — 확정(blur/Enter) 시점에만 반영한다. 비우면 `onCommit(null)`. 바깥에서 값이 바뀌면(글 상자에서 태그를
 * 고치는 등) 새 값으로 다시 그린다.
 */
function DraftNumber({
  id,
  value,
  placeholder,
  label,
  testId,
  disabled,
  min,
  onCommit,
}: {
  id: string;
  value: number | null;
  placeholder?: string;
  label: string;
  testId: string;
  disabled?: boolean;
  min?: number;
  onCommit: (value: number | null) => void;
}) {
  return (
    <Input
      id={id}
      key={value ?? 'empty'}
      inputMode="decimal"
      defaultValue={value ?? ''}
      placeholder={placeholder}
      aria-label={label}
      disabled={disabled}
      data-testid={testId}
      className="h-8 px-2 font-mono text-xs"
      onBlur={e => {
        const raw = e.target.value.trim();
        if (raw === '') {
          if (value !== null) onCommit(null);
          return;
        }
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || (min !== undefined && parsed < min)) {
          e.target.value = value === null ? '' : String(value);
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

/** 값이 어디서 왔는지: 이 줄의 태그 · 스타일. 태그면 "스타일 값으로" 단추를 함께 둔다. */
function SourceBadge({
  fromLine,
  labels: t,
  readOnly,
  testId,
  onReset,
}: {
  fromLine: boolean;
  labels: CueInspectorLabels;
  readOnly: boolean;
  testId: string;
  onReset: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span
        className={cn(
          'rounded px-1.5 py-0.5',
          fromLine ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
        )}
        data-testid={`${testId}-source`}
        data-source={fromLine ? 'line' : 'style'}
      >
        {fromLine ? t.lineOnly : t.fromStyle}
      </span>
      {fromLine && (
        <button
          type="button"
          className="text-primary hover:underline disabled:pointer-events-none disabled:opacity-50"
          disabled={readOnly}
          onClick={onReset}
          data-testid={`${testId}-reset`}
        >
          {t.useStyle}
        </button>
      )}
    </div>
  );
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
  playRes = {width: 384, height: 288},
}: CueInspectorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const lineTags = readLineTags(cue.text);
  const style = styles.find(item => item.Name === cue.style);
  const styleAlignment = styleNumber(style?.Alignment, 2);
  const alignment = lineTags.alignment ?? styleAlignment;
  const anchor = anchorPosition(alignment, playRes, {
    left: cue.marginL || styleNumber(style?.MarginL, 0),
    right: cue.marginR || styleNumber(style?.MarginR, 0),
    vertical: cue.marginV || styleNumber(style?.MarginV, 0),
  });
  const positionLocked = readOnly || lineTags.move;
  const setText = (text: string) => {
    if (text !== cue.text) onChange?.({text});
  };
  const setAxis = (axis: 'x' | 'y', value: number | null) => {
    if (value === null) {
      // 한 칸을 비우면 \pos 를 지운다 — 한 축만 있는 자리는 없다.
      setText(setPositionTag(cue.text, null));
      return;
    }
    const base = lineTags.position ?? anchor;
    setText(setPositionTag(cue.text, {...base, [axis]: value}));
  };
  const setFade = (edge: 'in' | 'out', value: number | null) => {
    const base = lineTags.fade ?? {in: 0, out: 0};
    setText(setFadeTag(cue.text, {...base, [edge]: value ?? 0}));
  };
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

      <InspectorSection title={t.position} testId="cue-inspector-position">
        <div className="grid gap-2">
          <SourceBadge
            fromLine={lineTags.alignment !== null || lineTags.position !== null}
            labels={t}
            readOnly={readOnly}
            testId="cue-position"
            onReset={() =>
              setText(setPositionTag(setAlignmentTag(cue.text, null), null))
            }
          />
          <div className="flex items-start gap-3">
            <div
              className="grid shrink-0 grid-cols-3 gap-0.5"
              role="radiogroup"
              aria-label={t.alignment}
              data-testid="cue-alignment"
            >
              {ALIGNMENT_GRID.map(value => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={alignment === value}
                  aria-label={`${t.alignment} ${value}`}
                  disabled={readOnly}
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-sm border text-[10px] tabular-nums',
                    alignment === value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent',
                    'disabled:pointer-events-none disabled:opacity-50'
                  )}
                  onClick={() =>
                    setText(
                      setAlignmentTag(cue.text, value === styleAlignment ? null : value)
                    )
                  }
                  data-testid={`cue-alignment-${value}`}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
              <InspectorField label={t.positionX} htmlFor={id('pos-x')}>
                <DraftNumber
                  id={id('pos-x')}
                  value={lineTags.position?.x ?? null}
                  placeholder={String(Math.round(anchor.x))}
                  label={t.positionX}
                  testId="cue-position-x"
                  disabled={positionLocked}
                  onCommit={value => setAxis('x', value)}
                />
              </InspectorField>
              <InspectorField label={t.positionY} htmlFor={id('pos-y')}>
                <DraftNumber
                  id={id('pos-y')}
                  value={lineTags.position?.y ?? null}
                  placeholder={String(Math.round(anchor.y))}
                  label={t.positionY}
                  testId="cue-position-y"
                  disabled={positionLocked}
                  onCommit={value => setAxis('y', value)}
                />
              </InspectorField>
            </div>
          </div>
          {lineTags.move && (
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="cue-position-move"
            >
              {t.moveLocked}
            </p>
          )}
        </div>
      </InspectorSection>

      <InspectorSection
        title={t.fade}
        collapsible
        defaultOpen={lineTags.fade !== null || lineTags.complexFade}
        testId="cue-inspector-fade"
      >
        <div className="grid grid-cols-2 gap-2">
          <InspectorField label={t.fadeIn} htmlFor={id('fade-in')}>
            <DraftNumber
              id={id('fade-in')}
              value={lineTags.fade?.in ?? null}
              placeholder="0"
              min={0}
              label={t.fadeIn}
              testId="cue-fade-in"
              disabled={readOnly || lineTags.complexFade}
              onCommit={value => setFade('in', value)}
            />
          </InspectorField>
          <InspectorField label={t.fadeOut} htmlFor={id('fade-out')}>
            <DraftNumber
              id={id('fade-out')}
              value={lineTags.fade?.out ?? null}
              placeholder="0"
              min={0}
              label={t.fadeOut}
              testId="cue-fade-out"
              disabled={readOnly || lineTags.complexFade}
              onCommit={value => setFade('out', value)}
            />
          </InspectorField>
        </div>
        {lineTags.complexFade && (
          <p
            className="mt-2 text-[11px] text-muted-foreground"
            data-testid="cue-fade-complex"
          >
            {t.fadeComplex}
          </p>
        )}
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
