import {forwardRef, useEffect, useImperativeHandle, useRef} from 'react';

import {defaultKeymap} from '@codemirror/commands';
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  Prec,
  RangeSetBuilder,
  StateField,
  type Extension,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  keymap,
  placeholder as placeholderExtension,
  WidgetType,
  type DecorationSet,
} from '@codemirror/view';

import {
  editorOffset,
  fromEditorText,
  parseTagBlock,
  rawOffset,
  toEditorText,
  type TagInfo,
  type TagKind,
  type TextEdit,
} from '@/lib/tags';
import {cn} from '@/ui/cn';

/** 칩에 보일 문구. 태그의 뜻마다 하나, 그리고 끔 · 주석 · 줄바꿈 · 붙는 공백. */
export type CueTextChipLabels = Record<TagKind, string> & {
  off: string;
  comment: string;
  softBreak: string;
  hardSpace: string;
};

const DEFAULT_CHIP_LABELS: CueTextChipLabels = {
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  strikeOut: 'Strike',
  color: 'Colour',
  alpha: 'Alpha',
  font: 'Font',
  fontSize: 'Size',
  position: 'Position',
  move: 'Move',
  fade: 'Fade',
  alignment: 'Align',
  border: 'Border',
  shadow: 'Shadow',
  blur: 'Blur',
  rotate: 'Rotate',
  scale: 'Scale',
  spacing: 'Spacing',
  karaoke: 'Karaoke',
  transform: 'Animate',
  clip: 'Clip',
  drawing: 'Drawing',
  origin: 'Origin',
  reset: 'Reset',
  other: 'Tag',
  off: 'off',
  comment: 'Note',
  softBreak: 'Soft break',
  hardSpace: 'Space',
};

/** 값을 보일 만한 태그. 나머지는 이름만 보인다(원문은 칩에 올리면 보인다). */
const VALUE_KINDS = new Set<TagKind>([
  'font',
  'fontSize',
  'position',
  'fade',
  'alignment',
  'border',
  'shadow',
  'blur',
  'rotate',
  'scale',
  'spacing',
]);

function tagLabel(tag: TagInfo, labels: CueTextChipLabels): string {
  if (tag.kind === 'other') return tag.raw;
  const name = labels[tag.kind];
  if (tag.off) return `${name} ${labels.off}`;
  if (VALUE_KINDS.has(tag.kind) && tag.value) {
    return `${name} ${tag.value.replace(/^\(|\)$/g, '')}`;
  }
  return name;
}

/** 칩 하나. 블록 · `\n` · `\h` 를 대신해 그린다. */
class ChipWidget extends WidgetType {
  constructor(
    readonly raw: string,
    readonly label: string,
    readonly kind: string,
    readonly color?: string
  ) {
    super();
  }

  eq(other: ChipWidget) {
    return (
      other.raw === this.raw && other.label === this.label && other.color === this.color
    );
  }

  toDOM() {
    const chip = document.createElement('span');
    chip.className = 'cue-chip';
    chip.dataset.chipKind = this.kind;
    chip.setAttribute('data-testid', 'cue-text-chip');
    chip.title = this.raw;
    if (this.color) {
      const swatch = document.createElement('span');
      swatch.className = 'cue-chip-swatch';
      swatch.style.backgroundColor = this.color;
      chip.appendChild(swatch);
    }
    chip.appendChild(document.createTextNode(this.label));
    return chip;
  }

  ignoreEvent() {
    return false;
  }
}

/** 칩 편집기 글에서 칩으로 접을 자리. */
function buildChips(doc: string, labels: CueTextChipLabels): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const pattern = /\{[^}]*\}|\\n|\\h/g;
  for (let found = pattern.exec(doc); found; found = pattern.exec(doc)) {
    const raw = found[0];
    let widget: ChipWidget;
    if (raw === '\\n') widget = new ChipWidget(raw, labels.softBreak, 'softBreak');
    else if (raw === '\\h') widget = new ChipWidget(raw, labels.hardSpace, 'hardSpace');
    else {
      const tags = parseTagBlock(raw.replace(/\n/g, '\\N'));
      if (tags.length === 0) {
        const note = raw.slice(1, -1).trim();
        widget = new ChipWidget(
          raw,
          note ? `${labels.comment}: ${note}` : labels.comment,
          'comment'
        );
      } else {
        widget = new ChipWidget(
          raw,
          tags.map(tag => tagLabel(tag, labels)).join(' · '),
          tags.length === 1 ? tags[0].kind : 'block',
          tags.find(tag => tag.color)?.color
        );
      }
    }
    builder.add(
      found.index,
      found.index + raw.length,
      Decoration.replace({widget, inclusive: false})
    );
  }
  return builder.finish();
}

function chipExtension(labels: CueTextChipLabels): Extension {
  const field = StateField.define<DecorationSet>({
    create: state => buildChips(state.doc.toString(), labels),
    update: (chips, tr) =>
      tr.docChanged ? buildChips(tr.state.doc.toString(), labels) : chips,
    provide: f => [
      EditorView.decorations.from(f),
      // 칩은 한 글자처럼 지나가고 Backspace 로 통째로 지워진다.
      EditorView.atomicRanges.of(view => view.state.field(f)),
    ],
  });
  return field;
}

/** 바깥(되돌리기 · 서식 막대)에서 값을 넣은 변경. 다시 `onChange` 로 올리지 않는다. */
const External = Annotation.define<boolean>();

const theme = EditorView.theme({
  '&': {fontSize: '14px'},
  '&.cm-focused': {outline: 'none'},
  '.cm-scroller': {fontFamily: 'inherit', lineHeight: 'inherit'},
  '.cm-content': {padding: '6px 0', fontFamily: 'inherit', caretColor: 'currentColor'},
  '.cm-line': {padding: '0 8px', lineHeight: '1.5'},
  '.cue-chip': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    margin: '0 1px',
    padding: '0 5px',
    borderRadius: '4px',
    fontSize: '11px',
    lineHeight: '17px',
    verticalAlign: 'baseline',
    background: 'color-mix(in oklab, currentColor 10%, transparent)',
    border: '1px solid color-mix(in oklab, currentColor 25%, transparent)',
    opacity: '0.85',
    cursor: 'default',
    whiteSpace: 'nowrap',
  },
  '.cue-chip-swatch': {
    display: 'inline-block',
    width: '8px',
    height: '8px',
    borderRadius: '2px',
    border: '1px solid color-mix(in oklab, currentColor 40%, transparent)',
  },
});

export interface CueTextEditorHandle {
  /** 원문 기준의 선택. */
  selection(): {start: number; end: number};
  /** 원문 편집 결과를 넣고 선택을 그 자리에 둔다(서식 막대). `onChange` 로 올라간다. */
  apply(edit: TextEdit): void;
  focus(): void;
}

export interface CueTextEditorProps {
  /** 원문(ASS 글). */
  value: string;
  /** 켜면 칩을 풀어 원문 그대로 보인다. 값은 같고 보기만 다르다. */
  showRaw?: boolean;
  chipLabels?: CueTextChipLabels;
  readOnly?: boolean;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  /** 한글을 조합하는 동안에는 부르지 않고, 조합이 끝나면 부른다. */
  onChange?: (value: string) => void;
  /** Enter — 다음 줄로. */
  onCommit?: () => void;
  /** Esc — 글 상자에서 나간다. */
  onLeave?: () => void;
}

/**
 * 태그를 숨긴 자막 글 편집기(CodeMirror 한 칸). 문서는 원문에서 `\N` 만 실제 줄바꿈으로 바꾼 글이고, `{…}` 블록 ·
 * `\n` · `\h` 는 칩으로 접는다. 칩에 올리면 원문 태그가 보인다. 되돌리기는 편집기 스토어의 기록 하나만 쓰므로 여기에는
 * 기록이 없다.
 *
 * 키: Enter = 다음 줄(`onCommit`), Shift+Enter = 줄바꿈(`\N`), Esc = 나가기(`onLeave`). 한글 조합 중의 Enter 는
 * 조합을 마치는 키다.
 */
const CueTextEditor = forwardRef<CueTextEditorHandle, CueTextEditorProps>(
  function CueTextEditor(
    {
      value,
      showRaw = false,
      chipLabels = DEFAULT_CHIP_LABELS,
      readOnly = false,
      ariaLabel,
      title,
      placeholder,
      className,
      onChange,
      onCommit,
      onLeave,
    },
    ref
  ) {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const chips = useRef(new Compartment());
    const editable = useRef(new Compartment());
    const callbacks = useRef({onChange, onCommit, onLeave});
    useEffect(() => {
      callbacks.current = {onChange, onCommit, onLeave};
    }, [onChange, onCommit, onLeave]);

    // 처음 한 번 만든다. 값 · 보기 · 읽기 전용은 아래 효과들이 맞춘다.
    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      let pending = false;
      const emit = (view: EditorView) => {
        pending = false;
        callbacks.current.onChange?.(fromEditorText(view.state.doc.toString()));
      };
      const view = new EditorView({
        parent: host,
        state: EditorState.create({
          doc: toEditorText(value),
          extensions: [
            Prec.highest(
              keymap.of([
                {
                  key: 'Enter',
                  run: target => {
                    if (target.composing) return false;
                    callbacks.current.onCommit?.();
                    return true;
                  },
                },
                {
                  key: 'Shift-Enter',
                  run: target => {
                    if (target.composing || target.state.readOnly) return false;
                    target.dispatch(target.state.replaceSelection('\n'), {
                      scrollIntoView: true,
                      userEvent: 'input',
                    });
                    return true;
                  },
                },
                {
                  key: 'Escape',
                  run: () => {
                    callbacks.current.onLeave?.();
                    return true;
                  },
                },
              ])
            ),
            // Enter 는 위에서 정한다. 조합 중의 Enter 가 기본 줄바꿈으로 빠지지 않게 기본 키에서 뺀다.
            keymap.of(defaultKeymap.filter(binding => binding.key !== 'Enter')),
            EditorView.lineWrapping,
            theme,
            chips.current.of(showRaw ? [] : chipExtension(chipLabels)),
            editable.current.of([
              EditorView.editable.of(!readOnly),
              EditorState.readOnly.of(readOnly),
            ]),
            placeholder ? placeholderExtension(placeholder) : [],
            EditorView.contentAttributes.of({
              'aria-label': ariaLabel ?? '',
              'aria-multiline': 'true',
              role: 'textbox',
              spellcheck: 'false',
              'data-testid': 'cue-text-editor',
            }),
            EditorView.updateListener.of(update => {
              if (!update.docChanged) return;
              if (update.transactions.some(tr => tr.annotation(External))) return;
              // 조합 중에는 올리지 않는다 — 조합이 끝나면 한 번에 올린다.
              if (update.view.composing) {
                pending = true;
                return;
              }
              emit(update.view);
            }),
            EditorView.domEventHandlers({
              compositionend: (_event, target) => {
                if (!pending) return false;
                // 조합의 마지막 변경이 들어온 다음에 읽는다.
                setTimeout(() => {
                  if (pending && !target.composing) emit(target);
                }, 0);
                return false;
              },
            }),
          ],
        }),
      });
      viewRef.current = view;
      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // 만드는 것은 처음 한 번뿐이다. 바뀌는 값은 아래 효과들이 반영한다.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 바깥에서 값이 바뀌면(되돌리기 등) 문서를 바꾼다. 같으면 아무것도 하지 않는다.
    useEffect(() => {
      const view = viewRef.current;
      if (!view || view.composing) return;
      const current = view.state.doc.toString();
      const next = toEditorText(value);
      if (current === next) return;
      const head = Math.min(view.state.selection.main.head, next.length);
      view.dispatch({
        changes: {from: 0, to: current.length, insert: next},
        selection: EditorSelection.cursor(head),
        annotations: External.of(true),
      });
    }, [value]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: chips.current.reconfigure(showRaw ? [] : chipExtension(chipLabels)),
      });
    }, [showRaw, chipLabels]);

    useEffect(() => {
      viewRef.current?.dispatch({
        effects: editable.current.reconfigure([
          EditorView.editable.of(!readOnly),
          EditorState.readOnly.of(readOnly),
        ]),
      });
    }, [readOnly]);

    useImperativeHandle(
      ref,
      () => ({
        selection() {
          const view = viewRef.current;
          if (!view) return {start: 0, end: 0};
          const doc = view.state.doc.toString();
          const {from, to} = view.state.selection.main;
          return {start: rawOffset(doc, from), end: rawOffset(doc, to)};
        },
        apply(edit) {
          const view = viewRef.current;
          if (!view) return;
          const next = toEditorText(edit.value);
          view.dispatch({
            changes: {from: 0, to: view.state.doc.length, insert: next},
            selection: EditorSelection.range(
              editorOffset(edit.value, edit.selectionStart),
              editorOffset(edit.value, edit.selectionEnd)
            ),
            userEvent: 'input',
          });
          view.focus();
        },
        focus() {
          viewRef.current?.focus();
        },
      }),
      []
    );

    return (
      <div
        ref={hostRef}
        title={title}
        className={cn(
          'min-h-[64px] rounded-md border bg-background text-sm focus-within:ring-1 focus-within:ring-ring',
          readOnly && 'opacity-60',
          // 원문 보기는 태그의 글자를 맞춰 읽게 고정폭이다.
          showRaw && 'font-mono',
          className
        )}
        data-testid="cue-text-editor-box"
        data-raw={showRaw || undefined}
      />
    );
  }
);

export default CueTextEditor;
