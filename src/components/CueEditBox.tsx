import NumberInput from '@/ui/NumberInput';
import {Checkbox} from '@/ui/checkbox';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {formatAssTime, parseAssTimeInput} from '@/lib/convert';
import type {AssCue, AssStyle} from '@/lib/document';
import {MIN_CUE_SECONDS} from '@/lib/timeline';

export interface CueEditBoxLabels {
  empty: string;
  comment: string;
  layer: string;
  start: string;
  end: string;
  duration: string;
  style: string;
  actor: string;
  effect: string;
  marginL: string;
  marginR: string;
  marginV: string;
}

const DEFAULT_LABELS: CueEditBoxLabels = {
  empty: 'Pick a row to edit it.',
  comment: 'Comment',
  layer: 'Layer',
  start: 'Start',
  end: 'End',
  duration: 'Duration',
  style: 'Style',
  actor: 'Actor',
  effect: 'Effect',
  marginL: 'Left',
  marginR: 'Right',
  marginV: 'Vertical',
};

export interface CueEditBoxProps {
  /** 편집 대상. 선택이 없으면 null. */
  cue?: AssCue | null;
  styles?: AssStyle[];
  labels?: Partial<CueEditBoxLabels>;
  readOnly?: boolean;
  onChange?: (patch: Partial<Omit<AssCue, 'id'>>) => void;
}

/** 마진·레이어는 0 이상 정수다. 읽을 수 없는 입력은 0 으로 떨어뜨린다. */
function toWhole(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

/** 시간 입력 — 확정(blur/Enter) 시점에만 반영하고, 형식이 어긋나면 되돌린다. */
function TimeField({
  value,
  label,
  testId,
  disabled,
  onCommit,
}: {
  value: number;
  label: string;
  testId: string;
  disabled?: boolean;
  onCommit: (seconds: number) => void;
}) {
  return (
    <Input
      key={value}
      defaultValue={formatAssTime(value * 1000)}
      aria-label={label}
      disabled={disabled}
      data-testid={testId}
      className="h-8 w-28 font-mono text-xs"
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

/**
 * Aegisub 식 편집 박스. 목록이 고른 한 줄의 글 밖의 필드(주석 · 레이어 · 시간 · 스타일 · 화자 · 이펙트 · 여백)를
 * 고친다. 글은 목록의 펼친 줄에서 고친다.
 */
export default function CueEditBox({
  cue = null,
  styles = [],
  labels,
  readOnly = false,
  onChange,
}: CueEditBoxProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  if (!cue) {
    return (
      <div className="flex items-center justify-center p-4" data-testid="cue-edit-box">
        <p className="text-sm text-muted-foreground" data-testid="cue-edit-empty">
          {t.empty}
        </p>
      </div>
    );
  }

  const duration = Math.max(0, cue.end - cue.start);

  return (
    <div className="flex flex-col gap-2 p-2" data-testid="cue-edit-box">
      {/* 1행 — 주석·레이어·시간 */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs">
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

        <div className="flex items-center gap-1">
          <Label className="text-xs text-muted-foreground">{t.layer}</Label>
          <NumberInput
            spinnerSize="sm"
            wrapperClassName="w-20"
            min={0}
            step={1}
            value={cue.layer}
            disabled={readOnly}
            aria-label={t.layer}
            className="h-8"
            data-testid="cue-layer"
            onChange={e => onChange?.({layer: toWhole(e.target.value)})}
          />
        </div>

        <TimeField
          value={cue.start}
          label={t.start}
          testId="cue-start"
          disabled={readOnly}
          onCommit={seconds =>
            // 시작이 끝을 넘어서면 길이 0 이 되지 않게 끝도 민다.
            onChange?.({start: seconds, end: Math.max(cue.end, seconds)})
          }
        />
        <TimeField
          value={cue.end}
          label={t.end}
          testId="cue-end"
          disabled={readOnly}
          onCommit={seconds =>
            onChange?.({end: seconds, start: Math.min(cue.start, seconds)})
          }
        />
        <TimeField
          value={duration}
          label={t.duration}
          testId="cue-duration"
          disabled={readOnly}
          // 길이를 고치면 시작은 그대로 두고 끝을 옮긴다 — 자막을 맞출 때
          // 움직이는 쪽은 언제나 끝이다.
          onCommit={seconds =>
            onChange?.({end: cue.start + Math.max(MIN_CUE_SECONDS, seconds)})
          }
        />
      </div>

      {/* 2행 — 스타일·화자·이펙트·마진 */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={cue.style}
          disabled={readOnly}
          onValueChange={value => onChange?.({style: value})}
        >
          <SelectTrigger
            className="h-8 w-36"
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

        <Input
          value={cue.name}
          disabled={readOnly}
          placeholder={t.actor}
          aria-label={t.actor}
          data-testid="cue-actor"
          className="h-8 w-28 text-xs"
          onChange={e => onChange?.({name: e.target.value})}
        />

        <Input
          key={cue.id}
          defaultValue={cue.effect?.name ?? ''}
          disabled={readOnly}
          placeholder={t.effect}
          aria-label={t.effect}
          data-testid="cue-effect"
          className="h-8 w-28 text-xs"
          onBlur={e => {
            const next = e.target.value.trim();
            // 이름이 그대로면 손대지 않는다 — banner/scroll 이펙트의 파라미터를
            // 이름만 다시 적는 것으로 지워 버리면 안 된다.
            if (next === (cue.effect?.name ?? '')) return;
            onChange?.({effect: next ? {name: next} : undefined});
          }}
        />

        {(['marginL', 'marginR', 'marginV'] as const).map(key => (
          <div key={key} className="flex items-center gap-1">
            <Label className="text-xs text-muted-foreground">{t[key]}</Label>
            <NumberInput
              spinnerSize="sm"
              wrapperClassName="w-20"
              min={0}
              step={1}
              value={cue[key]}
              disabled={readOnly}
              aria-label={t[key]}
              className="h-8"
              data-testid={`cue-${key}`}
              onChange={e => onChange?.({[key]: toWhole(e.target.value)})}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
