import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type UIEvent,
} from 'react';

import {
  Bold,
  Braces,
  Filter,
  Italic,
  MoreHorizontal,
  Plus,
  Strikethrough,
  Type,
  Underline,
} from 'lucide-react';

import CueTextEditor, {
  type CueTextChipLabels,
  type CueTextEditorHandle,
} from '@/components/CueTextEditor';
import {formatAssTime} from '@/lib/convert';
import {cpsLevel, cueCpsRounded, displayLength} from '@/lib/cps';
import type {AssCue, AssCueKind, AssStyle} from '@/lib/document';
import {ROW_HEIGHT, rowWindow, scrollTopForRow} from '@/lib/grid';
import {matchRanges, type SearchOptions} from '@/lib/search';
import {
  colorTag,
  fontSizeTag,
  fontTag,
  insertTag,
  toggleTag,
  visibleText,
  type TextEdit,
  type ToggleTagName,
} from '@/lib/tags';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import Hint from '@/ui/Hint';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import NumberInput from '@/ui/NumberInput';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';

export interface CueListLabels {
  add: string;
  rows: string;
  fastOnly: string;
  empty: string;
  emptyFiltered: string;
  comment: string;
  selected: string;
  rowMenu: string;
  insertBefore: string;
  insertAfter: string;
  duplicate: string;
  delete: string;
  makeComment: string;
  makeDialogue: string;
  setStyle: string;
  setLayer: string;
  shiftTimes: string;
  clearSelection: string;
  text: string;
  bold: string;
  italic: string;
  underline: string;
  strikeOut: string;
  primaryColor: string;
  formatMore: string;
  font: string;
  fontSize: string;
  outlineColor: string;
  showTags: string;
  hint: string;
  characters: string;
  cps: string;
}

const DEFAULT_LABELS: CueListLabels = {
  add: 'Add cue',
  rows: 'rows',
  fastOnly: 'Fast rows only',
  empty: 'No cues yet. Add one to get started.',
  emptyFiltered: 'No row reads too fast.',
  comment: 'Comment',
  selected: 'selected',
  rowMenu: 'Row actions',
  insertBefore: 'Insert before',
  insertAfter: 'Insert after',
  duplicate: 'Duplicate',
  delete: 'Delete',
  makeComment: 'Make comment',
  makeDialogue: 'Make dialogue',
  setStyle: 'Set style',
  setLayer: 'Set layer',
  shiftTimes: 'Shift times…',
  clearSelection: 'Clear selection',
  text: 'Text',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  strikeOut: 'Strike out',
  primaryColor: 'Text colour',
  formatMore: 'More formatting',
  font: 'Font name',
  fontSize: 'Font size',
  outlineColor: 'Outline colour',
  showTags: 'Show tags',
  hint: 'Enter moves to the next row, Shift+Enter inserts a line break.',
  characters: 'chars',
  cps: 'CPS',
};

/** 클릭 조합이 선택을 어떻게 바꾸는지. */
export type CueSelectMode = 'replace' | 'toggle' | 'extend';

export interface CueListProps {
  cues: AssCue[];
  /** 스타일 칩 · 일괄 스타일 메뉴. 기본 스타일(`Default`, 없으면 첫 스타일)은 칩을 그리지 않는다. */
  styles?: AssStyle[];
  selectedIds?: string[];
  /** 펼쳐 편집하는 줄. 하나만 골랐을 때의 그 줄이다. */
  activeId?: string | null;
  /** 재생 위치(초). 지금 화면에 보이는 큐를 표시한다. */
  currentTime?: number;
  labels?: Partial<CueListLabels>;
  /** 글 상자의 태그 칩 문구. */
  chipLabels?: CueTextChipLabels;
  readOnly?: boolean;
  onSelect?: (id: string, mode: CueSelectMode) => void;
  onAdd?: () => void;
  onInsert?: (id: string, where: 'before' | 'after') => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (ids: string[]) => void;
  onSetKind?: (ids: string[], kind: AssCueKind) => void;
  /** 고른 줄의 같은 필드를 한꺼번에 바꾼다. */
  onBulkPatch?: (ids: string[], patch: {style?: string; layer?: number}) => void;
  /** 시간 이동 대화상자를 연다. */
  onShiftTimes?: () => void;
  /** 여러 줄 선택을 푼다(일괄 막대의 "선택 해제"). */
  onClearSelection?: () => void;
  /** 펼친 줄의 글을 고친다. */
  onChange?: (patch: Partial<Omit<AssCue, 'id'>>) => void;
  /** Enter — 다음 줄로. 마지막 줄이면 호출자가 새 줄을 만든다. */
  onCommit?: () => void;
  /** 찾기에 맞은 줄. 칠해서 보인다. */
  matchIds?: ReadonlySet<string>;
  /** 찾기 조건. 글(`text`)을 찾을 때 접힌 줄의 글 안에서 맞은 곳을 칠한다. */
  highlight?: SearchOptions | null;
}

/** 맞은 곳을 `<mark>` 로 감싼 글. */
function HighlightedText({
  text,
  options,
}: {
  text: string;
  options?: SearchOptions | null;
}) {
  const ranges =
    options && (options.field ?? 'text') === 'text' ? matchRanges(text, options) : [];
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let at = 0;
  ranges.forEach((range, i) => {
    if (range.start > at) parts.push(text.slice(at, range.start));
    parts.push(
      <mark
        key={i}
        className="rounded-sm bg-amber-300/70 text-inherit dark:bg-amber-500/50"
        data-testid="cue-text-match"
      >
        {text.slice(range.start, range.end)}
      </mark>
    );
    at = range.end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}

/** 일괄 지정할 수 있는 레이어 값. 그 이상은 속성 패널에서 친다. */
const LAYER_CHOICES = [0, 1, 2, 3];

/** 읽기 속도가 넘칠수록 붉게. 색만으로 판단하지 않도록 숫자도 함께 보인다. */
const CPS_BADGE: Record<ReturnType<typeof cpsLevel>, string> = {
  ok: 'text-muted-foreground',
  warn: 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
  danger: 'bg-destructive/25 text-destructive',
};

const TOGGLES: {name: ToggleTagName; icon: typeof Bold; label: keyof CueListLabels}[] =
  [
    {name: 'b', icon: Bold, label: 'bold'},
    {name: 'i', icon: Italic, label: 'italic'},
    {name: 'u', icon: Underline, label: 'underline'},
    {name: 's', icon: Strikethrough, label: 'strikeOut'},
  ];

function selectMode(e: {ctrlKey: boolean; metaKey: boolean; shiftKey: boolean}) {
  if (e.shiftKey) return 'extend' as const;
  if (e.ctrlKey || e.metaKey) return 'toggle' as const;
  return 'replace' as const;
}

/** 입력 요소에서 시작한 키 · 누르기는 목록이 가로채지 않는다. */
function fromField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

function defaultStyleName(styles: AssStyle[]): string | undefined {
  return styles.some(style => style.Name === 'Default') ? 'Default' : styles[0]?.Name;
}

/**
 * 자막 목록. 행은 카드(번호 · 시각 · 글 · 읽기 속도)이고, 하나만 고르면 그 줄이 펼쳐져 그 자리에서 글을 고친다.
 * 오른쪽 버튼 메뉴와 펼친 줄의 `⋯` 메뉴로 줄을 다룬다. 줄이 많으면 보이는 것만 그린다(`lib/grid`).
 */
export default function CueList({
  cues,
  styles = [],
  selectedIds = [],
  activeId = null,
  currentTime = 0,
  labels,
  chipLabels,
  readOnly = false,
  onSelect,
  onAdd,
  onInsert,
  onDuplicate,
  onDelete,
  onSetKind,
  onBulkPatch,
  onShiftTimes,
  onClearSelection,
  onChange,
  onCommit,
  matchIds,
  highlight = null,
}: CueListProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [fastOnly, setFastOnly] = useState(false);
  // 태그 원문 보기. 줄을 옮겨도 이어지고, 저장하지 않는다.
  const [showTags, setShowTags] = useState(false);
  const selected = new Set(selectedIds);
  const baseStyle = defaultStyleName(styles);

  // 원래 번호를 지키며 거른다.
  const rows = useMemo(() => {
    const all = cues.map((cue, index) => ({cue, index}));
    return fastOnly
      ? all.filter(({cue}) => cpsLevel(cueCpsRounded(cue)) !== 'ok')
      : all;
  }, [cues, fastOnly]);

  // 재는 쪽은 state(리렌더가 필요하다), 끌어오는 쪽은 ref(직접 쓴다).
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const attachScroll = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setScrollEl(el);
  }, []);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(480);
  useEffect(() => {
    if (!scrollEl) return;
    const observer = new ResizeObserver(() => setViewport(scrollEl.clientHeight));
    observer.observe(scrollEl);
    return () => observer.disconnect();
  }, [scrollEl]);

  // 펼친 줄의 실제 높이. 가상 스크롤의 여백이 이 값을 따른다.
  const [activeEl, setActiveEl] = useState<HTMLDivElement | null>(null);
  const [activeHeight, setActiveHeight] = useState(ROW_HEIGHT);
  useEffect(() => {
    if (!activeEl) return;
    const observer = new ResizeObserver(() => setActiveHeight(activeEl.offsetHeight));
    observer.observe(activeEl);
    return () => observer.disconnect();
  }, [activeEl]);

  const editingId = selectedIds.length <= 1 ? activeId : null;
  const activeIndex = activeId ? rows.findIndex(row => row.cue.id === activeId) : -1;
  const expanded =
    editingId && activeIndex >= 0 ? {index: activeIndex, height: activeHeight} : null;
  const range = rowWindow(rows.length, scrollTop, viewport, {expanded});
  const visible = rows.slice(range.start, range.end);

  // 활성 줄이 밖으로 나가면 끌어온다. 키보드 이동 · 찾기가 화면 밖으로 가면 무엇이 골라졌는지 알 수 없다.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || activeIndex < 0) return;
    const next = scrollTopForRow(activeIndex, el.scrollTop, el.clientHeight, {
      total: rows.length,
    });
    if (next !== null) el.scrollTop = next;
    // 펼친 높이가 바뀔 때마다 끌어오면 글을 치는 동안 화면이 튄다. 고른 줄이 바뀔 때만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) =>
    setScrollTop(e.currentTarget.scrollTop);

  const moveActive = (delta: number, extend: boolean) => {
    if (rows.length === 0) return;
    const from = activeIndex < 0 ? 0 : activeIndex;
    const next = Math.max(0, Math.min(rows.length - 1, from + delta));
    onSelect?.(rows[next].cue.id, extend ? 'extend' : 'replace');
  };

  const menuTarget = activeId ?? selectedIds[0] ?? null;
  const menuIds = selectedIds.length > 0 ? selectedIds : menuTarget ? [menuTarget] : [];
  const allCommented =
    menuIds.length > 0 &&
    menuIds.every(id => cues.find(cue => cue.id === id)?.kind === 'comment');

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // 글을 치는 중이면 방향키는 커서 이동이고 Delete 는 글자 지우기다.
    if (fromField(e.target)) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActive(1, e.shiftKey);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActive(-1, e.shiftKey);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveActive(-rows.length, e.shiftKey);
    } else if (e.key === 'End') {
      e.preventDefault();
      moveActive(rows.length, e.shiftKey);
    } else if (e.key === 'Delete' && !readOnly && menuIds.length > 0) {
      e.preventDefault();
      onDelete?.(menuIds);
    }
  };

  // 오른쪽 버튼은 선택 밖의 줄을 눌렀을 때만 선택을 옮긴다 — 여러 줄을 골라 둔 채로 메뉴를 열면 그 선택 전체가
  // 대상이어야 한다.
  const handleContextMenu = (cue: AssCue) => {
    if (!selected.has(cue.id)) onSelect?.(cue.id, 'replace');
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>, cue: AssCue) => {
    if (e.button !== 0) return;
    // 펼친 줄의 편집 칸 · 단추를 누른 것은 줄 고르기가 아니다.
    if ((e.target as HTMLElement).closest('[data-row-editor], button')) return;
    onSelect?.(cue.id, selectMode(e));
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="event-grid">
      <div className="flex shrink-0 items-center gap-2 border-b px-2 py-1.5">
        <Button
          type="button"
          size="sm"
          disabled={readOnly}
          onClick={onAdd}
          data-testid="cue-add"
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {t.add}
        </Button>
        <span
          className="text-xs tabular-nums text-muted-foreground"
          data-testid="cue-list-count"
        >
          {cues.length} {t.rows}
        </span>
        <Button
          type="button"
          size="sm"
          variant={fastOnly ? 'secondary' : 'ghost'}
          className="ml-auto h-7 px-2 text-xs"
          aria-pressed={fastOnly}
          onClick={() => setFastOnly(value => !value)}
          data-testid="cue-list-fast-only"
        >
          <Filter className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {t.fastOnly}
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground" data-testid="event-grid-empty">
          {cues.length === 0 ? t.empty : t.emptyFiltered}
        </p>
      ) : (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              ref={attachScroll}
              className="min-h-0 flex-1 overflow-y-auto outline-none"
              tabIndex={0}
              role="list"
              aria-label={t.text}
              onScroll={handleScroll}
              onKeyDown={handleKeyDown}
              data-virtualized={range.paddingTop + range.paddingBottom > 0 || undefined}
            >
              {range.paddingTop > 0 && (
                <div aria-hidden="true" style={{height: range.paddingTop}} />
              )}

              {visible.map(({cue, index}) => {
                const playing = currentTime >= cue.start && currentTime < cue.end;
                const isSelected = selected.has(cue.id);
                const editing = cue.id === editingId;
                const cps = cueCpsRounded(cue);
                const level = cpsLevel(cps);
                const matched = matchIds?.has(cue.id) ?? false;
                return (
                  <div
                    key={cue.id}
                    ref={editing ? setActiveEl : undefined}
                    role="listitem"
                    data-testid="event-row"
                    data-selected={isSelected || undefined}
                    data-active={cue.id === activeId || undefined}
                    data-playing={playing || undefined}
                    data-match={matched || undefined}
                    style={editing ? undefined : {height: ROW_HEIGHT}}
                    className={cn(
                      'relative flex flex-col overflow-hidden border-b border-border/60 px-2 py-1 transition-colors',
                      isSelected
                        ? 'bg-primary/10'
                        : matched
                          ? 'bg-amber-500/10'
                          : playing && 'bg-accent/40',
                      cue.kind === 'comment' && 'text-muted-foreground',
                      editing &&
                        'outline outline-1 -outline-offset-1 outline-primary/50'
                    )}
                    onPointerDown={e => handlePointerDown(e, cue)}
                    onContextMenu={() => handleContextMenu(cue)}
                  >
                    {playing && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 w-0.5 bg-red-500"
                      />
                    )}
                    <div className="flex h-5 shrink-0 items-center gap-2 text-xs">
                      <span className="w-6 shrink-0 text-right tabular-nums text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                        <span data-testid="cue-row-start">
                          {formatAssTime(cue.start * 1000)}
                        </span>
                        {' – '}
                        <span data-testid="cue-row-end">
                          {formatAssTime(cue.end * 1000)}
                        </span>
                      </span>
                      {cue.kind === 'comment' && (
                        <span className="rounded border border-dashed px-1 text-[10px]">
                          {t.comment}
                        </span>
                      )}
                      {cue.style !== baseStyle && (
                        <span
                          className="truncate rounded bg-muted px-1 text-[10px]"
                          data-testid="cue-row-style"
                        >
                          {cue.style}
                        </span>
                      )}
                      {cue.name && (
                        <span className="truncate text-[11px] text-muted-foreground">
                          {cue.name}
                        </span>
                      )}
                      <span className="ml-auto" />
                      {cps !== null && (
                        <span
                          className={cn(
                            'shrink-0 rounded px-1 tabular-nums',
                            CPS_BADGE[level]
                          )}
                          data-testid="cue-cps"
                          data-cps-level={level}
                        >
                          {cps}
                        </span>
                      )}
                      {editing && (
                        <RowMenu
                          labels={t}
                          readOnly={readOnly}
                          commented={cue.kind === 'comment'}
                          onInsert={where => onInsert?.(cue.id, where)}
                          onDuplicate={() => onDuplicate?.(cue.id)}
                          onToggleComment={() =>
                            onSetKind?.(
                              [cue.id],
                              cue.kind === 'comment' ? 'dialogue' : 'comment'
                            )
                          }
                          onDelete={() => onDelete?.([cue.id])}
                        />
                      )}
                    </div>

                    {editing ? (
                      <ActiveCueEditor
                        cue={cue}
                        labels={t}
                        chipLabels={chipLabels}
                        showTags={showTags}
                        onShowTagsChange={setShowTags}
                        readOnly={readOnly}
                        onChange={onChange}
                        onCommit={onCommit}
                        onLeave={() => scrollRef.current?.focus()}
                      />
                    ) : (
                      <p
                        className={cn(
                          'line-clamp-2 whitespace-pre-line pl-8 text-[13px] leading-[18px]',
                          cue.kind === 'comment' && 'italic'
                        )}
                        data-testid="cue-text"
                      >
                        <HighlightedText
                          text={visibleText(cue.text)}
                          options={highlight}
                        />
                      </p>
                    )}
                  </div>
                );
              })}

              {range.paddingBottom > 0 && (
                <div aria-hidden="true" style={{height: range.paddingBottom}} />
              )}
            </div>
          </ContextMenuTrigger>

          <ContextMenuContent className="w-52">
            <ContextMenuItem
              disabled={readOnly || !menuTarget}
              onSelect={() => menuTarget && onInsert?.(menuTarget, 'before')}
              data-testid="event-insert-before"
            >
              {t.insertBefore}
            </ContextMenuItem>
            <ContextMenuItem
              disabled={readOnly || !menuTarget}
              onSelect={() => menuTarget && onInsert?.(menuTarget, 'after')}
              data-testid="event-insert-after"
            >
              {t.insertAfter}
            </ContextMenuItem>
            <ContextMenuItem
              disabled={readOnly || !menuTarget}
              onSelect={() => menuTarget && onDuplicate?.(menuTarget)}
              data-testid="event-duplicate"
            >
              {t.duplicate}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              disabled={readOnly || menuIds.length === 0}
              onSelect={() =>
                onSetKind?.(menuIds, allCommented ? 'dialogue' : 'comment')
              }
              data-testid="event-toggle-comment"
            >
              {allCommented ? t.makeDialogue : t.makeComment}
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger
                disabled={readOnly || menuIds.length === 0 || styles.length === 0}
                data-testid="event-set-style"
              >
                {t.setStyle}
              </ContextMenuSubTrigger>
              <ContextMenuSubContent>
                {styles.map(style => (
                  <ContextMenuItem
                    key={style.Name}
                    data-testid={`event-set-style-${style.Name}`}
                    onSelect={() => onBulkPatch?.(menuIds, {style: style.Name})}
                  >
                    {style.Name}
                  </ContextMenuItem>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuSub>
              <ContextMenuSubTrigger
                disabled={readOnly || menuIds.length === 0}
                data-testid="event-set-layer"
              >
                {t.setLayer}
              </ContextMenuSubTrigger>
              <ContextMenuSubContent>
                {LAYER_CHOICES.map(layer => (
                  <ContextMenuItem
                    key={layer}
                    data-testid={`event-set-layer-${layer}`}
                    onSelect={() => onBulkPatch?.(menuIds, {layer})}
                  >
                    {layer}
                  </ContextMenuItem>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuItem
              disabled={readOnly}
              onSelect={() => onShiftTimes?.()}
              data-testid="event-shift-times"
            >
              {t.shiftTimes}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              disabled={readOnly || menuIds.length === 0}
              className="text-destructive focus:text-destructive"
              onSelect={() => onDelete?.(menuIds)}
              data-testid="event-delete"
            >
              {t.delete}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}

      {selectedIds.length > 1 && (
        <div
          className="flex shrink-0 items-center gap-2 border-t bg-accent/60 px-3 py-1.5 text-xs"
          data-testid="cue-list-bulk-bar"
        >
          <span className="font-medium" data-testid="event-grid-selection-count">
            {selectedIds.length} {t.selected}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-6 px-2 text-xs"
            onClick={onClearSelection}
            data-testid="cue-list-clear-selection"
          >
            {t.clearSelection}
          </Button>
        </div>
      )}
    </div>
  );
}

/** 펼친 줄 머리의 `⋯` 메뉴. 오른쪽 버튼 메뉴를 모르는 사람도 줄을 다룰 수 있게 한다. */
function RowMenu({
  labels: t,
  readOnly,
  commented,
  onInsert,
  onDuplicate,
  onToggleComment,
  onDelete,
}: {
  labels: CueListLabels;
  readOnly: boolean;
  commented: boolean;
  onInsert: (where: 'before' | 'after') => void;
  onDuplicate: () => void;
  onToggleComment: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-5 w-6"
          disabled={readOnly}
          aria-label={t.rowMenu}
          data-testid="cue-row-menu"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onSelect={() => onInsert('before')}
          data-testid="cue-row-insert-before"
        >
          {t.insertBefore}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => onInsert('after')}
          data-testid="cue-row-insert-after"
        >
          {t.insertAfter}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate} data-testid="cue-row-duplicate">
          {t.duplicate}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onToggleComment} data-testid="cue-row-comment">
          {commented ? t.makeDialogue : t.makeComment}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={onDelete}
          data-testid="cue-row-delete"
        >
          {t.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 펼친 줄의 편집 칸: 서식 막대 · 글 상자 · 글자 수와 읽기 속도. */
function ActiveCueEditor({
  cue,
  labels: t,
  chipLabels,
  showTags,
  onShowTagsChange,
  readOnly,
  onChange,
  onCommit,
  onLeave,
}: {
  cue: AssCue;
  labels: CueListLabels;
  chipLabels?: CueTextChipLabels;
  showTags: boolean;
  onShowTagsChange: (show: boolean) => void;
  readOnly: boolean;
  onChange?: (patch: Partial<Omit<AssCue, 'id'>>) => void;
  onCommit?: () => void;
  onLeave: () => void;
}) {
  const textRef = useRef<CueTextEditorHandle>(null);
  const cps = cueCpsRounded(cue);
  const level = cpsLevel(cps);

  /** 서식 막대의 결과(원문과 선택)를 글 상자에 넣는다. 글 상자가 `onChange` 로 올린다. */
  const withSelection = useCallback(
    (make: (value: string, start: number, end: number) => TextEdit) => {
      const editor = textRef.current;
      if (!editor || readOnly) return;
      const {start, end} = editor.selection();
      editor.apply(make(cue.text, start, end));
    },
    [cue.text, readOnly]
  );

  const insert = (tag: string | null) => {
    if (tag) withSelection((value, start, end) => insertTag(value, start, end, tag));
  };

  const handleText = useCallback((text: string) => onChange?.({text}), [onChange]);

  return (
    <div
      className="flex flex-col gap-1 pb-1 pl-8 pt-1"
      data-row-editor
      onContextMenu={e => e.stopPropagation()}
    >
      <div className="flex items-center gap-0.5" data-testid="cue-tag-toolbar">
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
        <Hint label={t.primaryColor}>
          <input
            type="color"
            defaultValue="#ffffff"
            disabled={readOnly}
            aria-label={t.primaryColor}
            data-testid="cue-tag-color-1"
            className="mx-0.5 h-6 w-7 cursor-pointer rounded border bg-transparent"
            onChange={e => insert(colorTag(e.target.value, 1))}
          />
        </Hint>
        <Popover>
          <Hint label={t.formatMore}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={readOnly}
                aria-label={t.formatMore}
                data-testid="cue-tag-more"
              >
                <Type className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
          </Hint>
          <PopoverContent align="start" className="grid w-60 gap-2 p-3">
            <div className="grid gap-1">
              <Label className="text-xs">{t.font}</Label>
              <Input
                aria-label={t.font}
                data-testid="cue-tag-font"
                className="h-8 text-xs"
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  // 초점이 글 상자로 넘어가므로 Enter 가 거기서 줄바꿈이 되지 않게 막는다.
                  e.preventDefault();
                  insert(fontTag(e.currentTarget.value));
                }}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs">{t.fontSize}</Label>
              <NumberInput
                spinnerSize="sm"
                min={1}
                step={1}
                defaultValue=""
                aria-label={t.fontSize}
                data-testid="cue-tag-size"
                className="h-8 text-xs"
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  insert(fontSizeTag(Number(e.currentTarget.value)));
                }}
              />
            </div>
            <label className="flex items-center justify-between gap-2 text-xs">
              {t.outlineColor}
              <input
                type="color"
                defaultValue="#000000"
                aria-label={t.outlineColor}
                data-testid="cue-tag-color-3"
                className="h-7 w-8 cursor-pointer rounded border bg-transparent"
                onChange={e => insert(colorTag(e.target.value, 3))}
              />
            </label>
          </PopoverContent>
        </Popover>
        <Hint label={t.showTags}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-auto h-7 w-7 data-[state=on]:bg-accent data-[state=on]:text-accent-foreground"
            aria-label={t.showTags}
            aria-pressed={showTags}
            data-state={showTags ? 'on' : 'off'}
            data-testid="cue-show-tags"
            onClick={() => onShowTagsChange(!showTags)}
          >
            <Braces className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Hint>
      </div>

      <CueTextEditor
        ref={textRef}
        value={cue.text}
        showRaw={showTags}
        chipLabels={chipLabels}
        readOnly={readOnly}
        ariaLabel={t.text}
        title={t.hint}
        className={cn(cue.kind === 'comment' && 'italic text-muted-foreground')}
        onChange={handleText}
        onCommit={onCommit}
        onLeave={onLeave}
      />

      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate" data-testid="cue-edit-hint">
          {t.hint}
        </span>
        <span className="shrink-0 tabular-nums">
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
        </span>
      </div>
    </div>
  );
}
