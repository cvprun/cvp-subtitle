import {useCallback, useRef, type KeyboardEvent} from 'react';

import {Bold, Italic, Strikethrough, Underline} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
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
import {Textarea} from '@/ui/textarea';
import {formatAssTime, parseAssTimeInput} from '@/lib/convert';
import {cpsLevel, cueCpsRounded, displayLength} from '@/lib/cps';
import type {AssCue, AssStyle} from '@/lib/document';
import {
  colorTag,
  fontSizeTag,
  fontTag,
  insertBreak,
  insertTag,
  toggleTag,
  type TextEdit,
  type ToggleTagName,
} from '@/lib/tags';
import {MIN_CUE_SECONDS} from '@/lib/timeline';
import {cn} from '@/ui/cn';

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
  text: string;
  bold: string;
  italic: string;
  underline: string;
  strikeOut: string;
  font: string;
  fontSize: string;
  primaryColor: string;
  outlineColor: string;
  multiSelection: string;
  hint: string;
  characters: string;
  cps: string;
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
  text: 'Text',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  strikeOut: 'Strike out',
  font: 'Font name',
  fontSize: 'Font size',
  primaryColor: 'Primary colour',
  outlineColor: 'Outline colour',
  multiSelection: 'rows selected; edits apply to the active one',
  hint: 'Enter moves to the next row, Shift+Enter inserts a line break.',
  characters: 'chars',
  cps: 'CPS',
};

/** 그리드의 CPS 셀과 같은 색 규칙 — 두 자리가 어긋나면 어느 쪽을 믿을지 알 수 없다. */
const CPS_BADGE: Record<ReturnType<typeof cpsLevel>, string> = {
  ok: '',
  warn: 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
  danger: 'bg-destructive/25 text-destructive',
};

const TOGGLES: {
  name: ToggleTagName;
  icon: typeof Bold;
  label: keyof CueEditBoxLabels;
}[] = [
  {name: 'b', icon: Bold, label: 'bold'},
  {name: 'i', icon: Italic, label: 'italic'},
  {name: 'u', icon: Underline, label: 'underline'},
  {name: 's', icon: Strikethrough, label: 'strikeOut'},
];

export interface CueEditBoxProps {
  /** 편집 대상. 선택이 없으면 null. */
  cue?: AssCue | null;
  styles?: AssStyle[];
  /** 지금 골라 둔 줄 수. 2 이상이면 활성 줄만 고쳐진다고 알려 준다. */
  selectionCount?: number;
  labels?: Partial<CueEditBoxLabels>;
  readOnly?: boolean;
  onChange?: (patch: Partial<Omit<AssCue, 'id'>>) => void;
  /** Enter — 다음 줄로. 마지막 줄이면 호출자가 새 줄을 만든다. */
  onCommit?: () => void;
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
 * Aegisub 식 편집 박스.
 *
 * 그리드가 고른 한 줄의 모든 필드를 여기서 고친다. 태그 툴바는 문서를 다시
 * 파싱하지 않고 텍스트의 커서 자리에 오버라이드 블록을 끼운다.
 */
export default function CueEditBox({
  cue = null,
  styles = [],
  selectionCount = 0,
  labels,
  readOnly = false,
  onChange,
  onCommit,
}: CueEditBoxProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const textRef = useRef<HTMLTextAreaElement>(null);

  /** 태그 편집 결과를 문서에 반영하고 커서를 그 자리에 되돌린다. */
  const applyEdit = useCallback(
    (edit: TextEdit) => {
      onChange?.({text: edit.value});
      // 값이 리렌더로 돌아온 다음에 커서를 놓아야 브라우저가 끝으로 밀지 않는다.
      requestAnimationFrame(() => {
        const el = textRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(edit.selectionStart, edit.selectionEnd);
      });
    },
    [onChange]
  );

  const withSelection = useCallback(
    (make: (value: string, start: number, end: number) => TextEdit) => {
      const el = textRef.current;
      if (!el || readOnly) return;
      applyEdit(make(el.value, el.selectionStart, el.selectionEnd));
    },
    [applyEdit, readOnly]
  );

  if (!cue) {
    return (
      <div
        className="flex h-full items-center justify-center p-4"
        data-testid="cue-edit-box"
      >
        <p className="text-sm text-muted-foreground" data-testid="cue-edit-empty">
          {t.empty}
        </p>
      </div>
    );
  }

  const duration = Math.max(0, cue.end - cue.start);
  const cps = cueCpsRounded(cue);
  const level = cpsLevel(cps);

  const handleTextKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.shiftKey) {
      // ASS 는 실제 개행을 담지 못한다 — 줄바꿈은 언제나 \N 이다.
      withSelection(insertBreak);
      return;
    }
    onCommit?.();
  };

  return (
    <div className="flex h-full flex-col gap-2 p-2" data-testid="cue-edit-box">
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

      {/* 3행 — 태그 툴바 */}
      <div
        className="flex flex-wrap items-center gap-1 border-y py-1"
        data-testid="cue-tag-toolbar"
      >
        {TOGGLES.map(({name, icon: Icon, label}) => (
          <Hint key={name} label={t[label]}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={readOnly}
              aria-label={t[label]}
              data-testid={`cue-tag-${name}`}
              onClick={() =>
                withSelection((value, start, end) => toggleTag(value, start, end, name))
              }
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Hint>
        ))}

        <span className="mx-1 h-5 w-px bg-border" />

        <Input
          placeholder={t.font}
          aria-label={t.font}
          disabled={readOnly}
          data-testid="cue-tag-font"
          className="h-7 w-28 text-xs"
          onKeyDown={e => {
            if (e.key !== 'Enter') return;
            const tag = fontTag(e.currentTarget.value);
            if (tag) {
              withSelection((value, start, end) => insertTag(value, start, end, tag));
            }
          }}
        />
        <NumberInput
          spinnerSize="sm"
          wrapperClassName="w-20"
          min={1}
          step={1}
          defaultValue=""
          placeholder={t.fontSize}
          disabled={readOnly}
          aria-label={t.fontSize}
          data-testid="cue-tag-size"
          className="h-7 text-xs"
          onKeyDown={e => {
            if (e.key !== 'Enter') return;
            const tag = fontSizeTag(Number(e.currentTarget.value));
            if (tag) {
              withSelection((value, start, end) => insertTag(value, start, end, tag));
            }
          }}
        />

        <span className="mx-1 h-5 w-px bg-border" />

        {([1, 3] as const).map(slot => (
          <input
            key={slot}
            type="color"
            defaultValue={slot === 1 ? '#ffffff' : '#000000'}
            disabled={readOnly}
            aria-label={slot === 1 ? t.primaryColor : t.outlineColor}
            data-testid={`cue-tag-color-${slot}`}
            className="h-7 w-8 cursor-pointer rounded border bg-transparent"
            onChange={e => {
              const tag = colorTag(e.target.value, slot);
              withSelection((value, start, end) => insertTag(value, start, end, tag));
            }}
          />
        ))}
      </div>

      {/* 4행 — 본문 */}
      <Textarea
        ref={textRef}
        value={cue.text}
        disabled={readOnly}
        aria-label={t.text}
        spellCheck={false}
        data-testid="cue-text-editor"
        className={cn(
          'min-h-0 flex-1 resize-none font-mono text-sm',
          cue.kind === 'comment' && 'italic text-muted-foreground'
        )}
        onChange={e => onChange?.({text: e.target.value})}
        onKeyDown={handleTextKeyDown}
      />

      <div className="flex items-center justify-between gap-2 text-xs">
        <p className="text-muted-foreground" data-testid="cue-edit-hint">
          {selectionCount > 1 ? `${selectionCount} ${t.multiSelection}` : t.hint}
        </p>
        <p className="shrink-0 tabular-nums text-muted-foreground">
          <span data-testid="cue-char-count">
            {displayLength(cue.text)} {t.characters}
          </span>
          {cps !== null && (
            <span
              className={cn('ml-2 rounded px-1', CPS_BADGE[level])}
              data-testid="cue-cps-badge"
              data-cps-level={level}
            >
              {cps} {t.cps}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
