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
  /** `previousName` 이 있으면 개명, 없으면 추가/수정. */
  onChange?: (style: AssStyle, previousName?: string) => void;
  onDelete?: (name: string) => void;
}

export default function StyleEditor({
  styles,
  usage = {},
  labels,
  readOnly = false,
  onChange,
  onDelete,
}: StyleEditorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [selectedName, setSelectedName] = useState<string | null>(
    styles[0]?.Name ?? null
  );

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
    <div className="flex h-full min-h-0" data-testid="style-editor">
      <div className="w-44 shrink-0 border-r">
        <div className="flex items-center gap-1 border-b p-1">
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
        <ul className="overflow-y-auto">
          {styles.map(style => (
            <li key={style.Name}>
              <button
                type="button"
                onClick={() => setSelectedName(style.Name)}
                data-testid="style-item"
                data-selected={style.Name === selected?.Name || undefined}
                className={cn(
                  'flex w-full items-center justify-between px-2 py-1.5 text-left text-sm hover:bg-accent',
                  style.Name === selected?.Name && 'bg-accent font-medium'
                )}
              >
                <span className="truncate">{style.Name}</span>
                {usage[style.Name] ? (
                  <span className="ml-1 text-xs text-muted-foreground">
                    {usage[style.Name]}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {selected && (
        <div className="min-w-0 flex-1 space-y-3 overflow-y-auto p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <Label className="text-xs">{t.name}</Label>
              <Input
                value={selected.Name}
                disabled={readOnly}
                aria-label={t.name}
                className="h-8"
                data-testid="style-name"
                onChange={e => patch({Name: e.target.value})}
              />
            </div>
            <div className="min-w-32 flex-1">
              <Label className="text-xs">{t.font}</Label>
              <Input
                value={selected.Fontname}
                disabled={readOnly}
                aria-label={t.font}
                className="h-8"
                data-testid="style-font"
                onChange={e => patch({Fontname: e.target.value})}
              />
            </div>
            <div className="w-20">
              <Label className="text-xs">{t.size}</Label>
              <NumberInput
                value={selected.Fontsize}
                disabled={readOnly}
                aria-label={t.size}
                className="h-8"
                data-testid="style-size"
                onChange={e => patch({Fontsize: e.target.value})}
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

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COLOR_FIELDS.map(field => {
              const color = parseAssColor(selected[field.key]);
              return (
                <div key={field.key}>
                  <Label className="text-xs">{t[field.label]}</Label>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={color.hex}
                      disabled={readOnly}
                      aria-label={t[field.label]}
                      data-testid={`style-color-${field.key}`}
                      className="h-8 w-10 cursor-pointer rounded border bg-transparent"
                      onChange={e =>
                        patch({
                          [field.key]: formatAssColor({
                            hex: e.target.value,
                            opacity: color.opacity,
                          }),
                        } as Partial<AssStyle>)
                      }
                    />
                    <NumberInput
                      spinnerSize="sm"
                      wrapperClassName="w-20"
                      min={0}
                      max={1}
                      step={0.05}
                      value={color.opacity}
                      disabled={readOnly}
                      aria-label={`${t[field.label]} ${t.opacity}`}
                      data-testid={`style-opacity-${field.key}`}
                      className="h-8"
                      onChange={e =>
                        patch({
                          [field.key]: formatAssColor({
                            hex: color.hex,
                            opacity: Number(e.target.value),
                          }),
                        } as Partial<AssStyle>)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3">
            {TOGGLE_FIELDS.map(field => (
              <label key={field.key} className="flex items-center gap-1.5 text-sm">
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
            <label className="flex items-center gap-1.5 text-sm">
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
          </div>

          <div>
            <Label className="text-xs">{t.alignment}</Label>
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

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {NUMBER_FIELDS.map(field => (
              <div key={field.key}>
                <Label className="text-xs">{t[field.label]}</Label>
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
      )}
    </div>
  );
}
