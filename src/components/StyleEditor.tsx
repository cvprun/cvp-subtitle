import {useState} from 'react';

import {Copy, Plus, Trash2} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {formatAssColor, parseAssColor} from '@/lib/color';
import type {AssStyle} from '@/lib/document';
import {cn} from '@/ui/cn';

export interface StyleEditorLabels {
  add: string;
  duplicate: string;
  delete: string;
  name: string;
  font: string;
  size: string;
  primary: string;
  secondary: string;
  outlineColour: string;
  back: string;
  bold: string;
  italic: string;
  underline: string;
  strikeOut: string;
  outline: string;
  shadow: string;
  alignment: string;
  marginL: string;
  marginR: string;
  marginV: string;
  scaleX: string;
  scaleY: string;
  spacing: string;
  angle: string;
  borderStyle: string;
  opacity: string;
  inUse: string;
  lastStyle: string;
  advanced: string;
  sample: string;
}

const DEFAULT_LABELS: StyleEditorLabels = {
  add: 'Add style',
  duplicate: 'Duplicate',
  delete: 'Delete',
  name: 'Name',
  font: 'Font',
  size: 'Size',
  primary: 'Primary',
  secondary: 'Secondary',
  outlineColour: 'Outline',
  back: 'Shadow',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  strikeOut: 'Strikeout',
  outline: 'Outline width',
  shadow: 'Shadow depth',
  alignment: 'Alignment',
  marginL: 'Left',
  marginR: 'Right',
  marginV: 'Vertical',
  scaleX: 'Scale X',
  scaleY: 'Scale Y',
  spacing: 'Spacing',
  angle: 'Angle',
  borderStyle: 'Opaque box',
  opacity: 'Opacity',
  inUse: 'in use',
  lastStyle: 'A document needs at least one style.',
  advanced: 'Advanced',
  sample: 'Sample Abc 123',
};

/** ASS 정렬은 숫자 키패드 배치(1=좌하 … 9=우상)를 쓴다. */
const ALIGNMENT_GRID = [
  [7, 8, 9],
  [4, 5, 6],
  [1, 2, 3],
];

const COLOR_FIELDS = [
  {key: 'PrimaryColour', label: 'primary'},
  {key: 'SecondaryColour', label: 'secondary'},
  {key: 'OutlineColour', label: 'outlineColour'},
  {key: 'BackColour', label: 'back'},
] as const;

/** 맨 위에 두는 색. 나머지(보조 · 그림자)는 "고급" 에 접는다. */
const MAIN_COLOURS = new Set<string>(['PrimaryColour', 'OutlineColour']);

const TOGGLE_FIELDS = [
  {key: 'Bold', label: 'bold'},
  {key: 'Italic', label: 'italic'},
  {key: 'Underline', label: 'underline'},
  {key: 'StrikeOut', label: 'strikeOut'},
] as const;

const NUMBER_FIELDS = [
  {key: 'Outline', label: 'outline'},
  {key: 'Shadow', label: 'shadow'},
  {key: 'ScaleX', label: 'scaleX'},
  {key: 'ScaleY', label: 'scaleY'},
  {key: 'Spacing', label: 'spacing'},
  {key: 'Angle', label: 'angle'},
  {key: 'MarginL', label: 'marginL'},
  {key: 'MarginR', label: 'marginR'},
  {key: 'MarginV', label: 'marginV'},
] as const;

export interface StyleEditorProps {
  styles: AssStyle[];
  /** 스타일별 사용 중인 큐 수. 삭제 전 경고에 쓴다. */
  usage?: Record<string, number>;
  labels?: Partial<StyleEditorLabels>;
  readOnly?: boolean;
  /** 고른 스타일. 주면 바깥이 고른 것을 정한다(속성 패널의 "스타일 편집"). */
  selectedName?: string | null;
  onSelect?: (name: string) => void;
  /** `previousName` 이 있으면 개명, 없으면 추가/수정. */
  onChange?: (style: AssStyle, previousName?: string) => void;
  onDelete?: (name: string) => void;
}

/** ASS 색을 CSS 색으로. 투명도는 알파로 옮긴다. */
function cssColor(value: string): string {
  const {hex, opacity} = parseAssColor(value);
  const alpha = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${alpha}`;
}

/** 스타일 카드의 견본 글자. 그 스타일의 글꼴 · 색 · 굵기 · 기울임 · 외곽선색으로 그린다. */
function StyleSample({style, text}: {style: AssStyle; text: string}) {
  const outline = cssColor(style.OutlineColour);
  const width = Math.min(3, Math.max(0, Number(style.Outline) || 0));
  return (
    <span
      className="block truncate rounded bg-neutral-600 px-2 py-1 text-base"
      style={{
        fontFamily: `"${style.Fontname}", sans-serif`,
        color: cssColor(style.PrimaryColour),
        fontWeight: style.Bold === '-1' ? 700 : 400,
        fontStyle: style.Italic === '-1' ? 'italic' : 'normal',
        textDecoration:
          [
            style.Underline === '-1' && 'underline',
            style.StrikeOut === '-1' && 'line-through',
          ]
            .filter(Boolean)
            .join(' ') || 'none',
        textShadow:
          width > 0
            ? `${outline} ${width}px 0, ${outline} -${width}px 0, ${outline} 0 ${width}px, ${outline} 0 -${width}px`
            : undefined,
      }}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}

/** 색 하나 · 투명도 한 쌍. */
function ColourField({
  label,
  opacityLabel,
  value,
  testKey,
  readOnly,
  onChange,
}: {
  label: string;
  opacityLabel: string;
  value: string;
  testKey: string;
  readOnly: boolean;
  onChange: (value: string) => void;
}) {
  const color = parseAssColor(value);
  return (
    <div>
      <Label className="text-[11px] text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-1">
        <input
          type="color"
          value={color.hex}
          disabled={readOnly}
          aria-label={label}
          data-testid={`style-color-${testKey}`}
          className="h-8 w-9 shrink-0 cursor-pointer rounded border bg-transparent"
          onChange={e =>
            onChange(formatAssColor({hex: e.target.value, opacity: color.opacity}))
          }
        />
        <NumberInput
          spinnerSize="sm"
          wrapperClassName="min-w-0 flex-1"
          min={0}
          max={1}
          step={0.05}
          value={color.opacity}
          disabled={readOnly}
          aria-label={`${label} ${opacityLabel}`}
          data-testid={`style-opacity-${testKey}`}
          className="h-8"
          onChange={e =>
            onChange(formatAssColor({hex: color.hex, opacity: Number(e.target.value)}))
          }
        />
      </div>
    </div>
  );
}

/**
 * 스타일 관리. 속성 패널의 "스타일" 탭에 들어가는 세로 배치다: 위는 스타일 카드(견본 글자), 아래는 고른 스타일의
 * 편집. 편집은 바로 문서에 반영되어 미리보기가 따라온다. 덜 쓰는 필드는 "고급" 에 접어 둔다.
 */
export default function StyleEditor({
  styles,
  usage = {},
  labels,
  readOnly = false,
  selectedName: controlledName,
  onSelect,
  onChange,
  onDelete,
}: StyleEditorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [ownName, setOwnName] = useState<string | null>(styles[0]?.Name ?? null);
  const selectedName = controlledName !== undefined ? controlledName : ownName;
  const setSelectedName = (name: string) => {
    setOwnName(name);
    onSelect?.(name);
  };

  const selected =
    styles.find(style => style.Name === selectedName) ?? styles[0] ?? null;

  const patch = (changes: Partial<AssStyle>) => {
    if (!selected) return;
    const next = {...selected, ...changes};
    onChange?.(next, selected.Name);
    if (changes.Name !== undefined) setSelectedName(changes.Name);
  };

  const addStyle = () => {
    const base = selected ?? styles[0];
    if (!base) return;
    let name = `${base.Name} copy`;
    let n = 2;
    while (styles.some(style => style.Name === name)) {
      name = `${base.Name} copy ${n++}`;
    }
    onChange?.({...base, Name: name});
    setSelectedName(name);
  };

  return (
    <div className="flex flex-col" data-testid="style-editor">
      <div className="flex items-center gap-1 border-b px-2 py-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          disabled={readOnly}
          onClick={addStyle}
          data-testid="style-add"
        >
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {t.add}
        </Button>
      </div>
      <ul className="grid max-h-64 gap-1 overflow-y-auto border-b p-2">
        {styles.map(style => (
          <li key={style.Name}>
            <button
              type="button"
              onClick={() => setSelectedName(style.Name)}
              data-testid="style-item"
              data-selected={style.Name === selected?.Name || undefined}
              aria-pressed={style.Name === selected?.Name}
              className={cn(
                'grid w-full gap-1 rounded-md border p-1.5 text-left text-xs hover:bg-accent',
                style.Name === selected?.Name && 'border-primary bg-accent'
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{style.Name}</span>
                {usage[style.Name] ? (
                  <span className="shrink-0 text-muted-foreground">
                    {usage[style.Name]} {t.inUse}
                  </span>
                ) : null}
              </span>
              <StyleSample style={style} text={t.sample} />
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="space-y-3 p-3">
          <div className="flex items-end gap-1">
            <div className="min-w-0 flex-1">
              <Label className="text-[11px] text-muted-foreground">{t.name}</Label>
              <Input
                value={selected.Name}
                disabled={readOnly}
                aria-label={t.name}
                className="h-8"
                data-testid="style-name"
                onChange={e => patch({Name: e.target.value})}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              disabled={readOnly}
              onClick={addStyle}
              aria-label={t.duplicate}
              title={t.duplicate}
              data-testid="style-duplicate"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Hint label={styles.length <= 1 ? t.lastStyle : t.delete}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:text-destructive"
                disabled={readOnly || styles.length <= 1}
                aria-label={t.delete}
                onClick={() => onDelete?.(selected.Name)}
                data-testid="style-delete"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Hint>
          </div>

          {usage[selected.Name] ? (
            <p className="text-xs text-muted-foreground" data-testid="style-usage">
              {usage[selected.Name]} {t.inUse}
            </p>
          ) : null}

          <div className="grid grid-cols-[1fr_5rem] gap-2">
            <div className="min-w-0">
              <Label className="text-[11px] text-muted-foreground">{t.font}</Label>
              <Input
                value={selected.Fontname}
                disabled={readOnly}
                aria-label={t.font}
                className="h-8"
                data-testid="style-font"
                onChange={e => patch({Fontname: e.target.value})}
              />
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">{t.size}</Label>
              <NumberInput
                value={selected.Fontsize}
                disabled={readOnly}
                aria-label={t.size}
                className="h-8"
                data-testid="style-size"
                onChange={e => patch({Fontsize: e.target.value})}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {TOGGLE_FIELDS.map(field => (
              <label key={field.key} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  // ASS 는 참을 -1 로 쓴다.
                  checked={selected[field.key] === '-1'}
                  disabled={readOnly}
                  data-testid={`style-${field.key}`}
                  onChange={e =>
                    patch({
                      [field.key]: e.target.checked ? '-1' : '0',
                    } as Partial<AssStyle>)
                  }
                />
                {t[field.label]}
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {COLOR_FIELDS.filter(field => MAIN_COLOURS.has(field.key)).map(field => (
              <ColourField
                key={field.key}
                label={t[field.label]}
                opacityLabel={t.opacity}
                value={selected[field.key]}
                testKey={field.key}
                readOnly={readOnly}
                onChange={value => patch({[field.key]: value} as Partial<AssStyle>)}
              />
            ))}
          </div>

          <div>
            <Label className="text-[11px] text-muted-foreground">{t.alignment}</Label>
            <div
              className="mt-1 grid w-24 grid-cols-3 gap-1"
              role="group"
              aria-label={t.alignment}
            >
              {ALIGNMENT_GRID.flat().map(value => (
                <button
                  key={value}
                  type="button"
                  disabled={readOnly}
                  aria-label={`${t.alignment} ${value}`}
                  aria-pressed={selected.Alignment === String(value)}
                  data-testid={`style-align-${value}`}
                  className={cn(
                    'h-7 rounded border text-xs',
                    selected.Alignment === String(value)
                      ? 'border-primary bg-primary/20'
                      : 'hover:bg-accent'
                  )}
                  onClick={() => patch({Alignment: String(value)})}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <details className="group" data-testid="style-advanced">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
              {t.advanced}
            </summary>
            <div className="mt-2 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {COLOR_FIELDS.filter(field => !MAIN_COLOURS.has(field.key)).map(
                  field => (
                    <ColourField
                      key={field.key}
                      label={t[field.label]}
                      opacityLabel={t.opacity}
                      value={selected[field.key]}
                      testKey={field.key}
                      readOnly={readOnly}
                      onChange={value =>
                        patch({[field.key]: value} as Partial<AssStyle>)
                      }
                    />
                  )
                )}
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  // BorderStyle 3 = 불투명 상자, 1 = 외곽선+그림자.
                  checked={selected.BorderStyle === '3'}
                  disabled={readOnly}
                  data-testid="style-BorderStyle"
                  onChange={e => patch({BorderStyle: e.target.checked ? '3' : '1'})}
                />
                {t.borderStyle}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {NUMBER_FIELDS.map(field => (
                  <div key={field.key} className="min-w-0">
                    <Label className="truncate text-[11px] text-muted-foreground">
                      {t[field.label]}
                    </Label>
                    <NumberInput
                      value={selected[field.key]}
                      disabled={readOnly}
                      aria-label={t[field.label]}
                      data-testid={`style-${field.key}`}
                      className="h-8"
                      onChange={e =>
                        patch({[field.key]: e.target.value} as Partial<AssStyle>)
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
