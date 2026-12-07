import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type UIEvent,
} from 'react';

import {Plus} from 'lucide-react';

import {Button} from '@/ui/button';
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
import {formatAssTime} from '@/lib/convert';
import {cpsLevel, cueCpsRounded} from '@/lib/cps';
import type {AssCue, AssCueKind, AssStyle} from '@/lib/document';
import {ROW_HEIGHT, rowWindow, scrollTopForRow} from '@/lib/grid';
import {cn} from '@/ui/cn';

export interface EventGridLabels {
  add: string;
  index: string;
  layer: string;
  start: string;
  end: string;
  style: string;
  actor: string;
  effect: string;
  cps: string;
  text: string;
  empty: string;
  comment: string;
  selected: string;
  insertBefore: string;
  insertAfter: string;
  duplicate: string;
  delete: string;
  makeComment: string;
  makeDialogue: string;
  setStyle: string;
  setLayer: string;
  shiftTimes: string;
}

const DEFAULT_LABELS: EventGridLabels = {
  add: 'Add cue',
  index: '#',
  layer: 'L',
  start: 'Start',
  end: 'End',
  style: 'Style',
  actor: 'Actor',
  effect: 'Effect',
  cps: 'CPS',
  text: 'Text',
  empty: 'No cues yet. Add one to get started.',
  comment: 'Comment',
  selected: 'selected',
  insertBefore: 'Insert before',
  insertAfter: 'Insert after',
  duplicate: 'Duplicate',
  delete: 'Delete',
  makeComment: 'Make comment',
  makeDialogue: 'Make dialogue',
  setStyle: 'Set style',
  setLayer: 'Set layer',
  shiftTimes: 'Shift times…',
};

/** 클릭 조합이 선택을 어떻게 바꾸는지. */
export type CueSelectMode = 'replace' | 'toggle' | 'extend';

export interface EventGridProps {
  cues: AssCue[];
  /** 일괄 스타일 변경 메뉴에 채울 목록. 비면 그 항목이 표시되지 않는다. */
  styles?: AssStyle[];
  selectedIds?: string[];
  /** 편집 박스가 다루는 줄. 그리드에서는 테두리로 표시한다. */
  activeId?: string | null;
  /** 재생 위치(초). 지금 화면에 표시된 큐를 강조한다. */
  currentTime?: number;
  labels?: Partial<EventGridLabels>;
  readOnly?: boolean;
  onSelect?: (id: string, mode: CueSelectMode) => void;
  /** 행을 더블클릭하면 그 시작 시각으로 시크. */
  onSeek?: (seconds: number) => void;
  onAdd?: () => void;
  onInsert?: (id: string, where: 'before' | 'after') => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (ids: string[]) => void;
  onSetKind?: (ids: string[], kind: AssCueKind) => void;
  /** 고른 줄의 같은 필드를 한꺼번에 바꾼다. */
  onBulkPatch?: (ids: string[], patch: {style?: string; layer?: number}) => void;
  /** 시간 이동 다이얼로그를 연다. */
  onShiftTimes?: () => void;
}

/**
 * 일괄 지정할 수 있는 레이어 값. ASS 는 임의 정수를 허용하지만 실제로 쓰이는
 * 것은 앞의 몇 개라, 메뉴에서는 여기까지만 내고 그 이상은 편집 박스에서 친다.
 */
const LAYER_CHOICES = [0, 1, 2, 3];

/** 읽기 속도가 넘칠수록 셀을 붉게. 색만으로 판단하지 않도록 숫자도 함께 보인다. */
const CPS_CELL: Record<ReturnType<typeof cpsLevel>, string> = {
  ok: '',
  warn: 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
  danger: 'bg-destructive/25 text-destructive',
};

/**
 * 한 줄짜리 미리보기. 줄바꿈은 기호로 접어 행 높이가 흔들리지 않게 한다 —
 * 오버라이드 태그는 남겨 둔다(어느 줄에 태그가 붙었는지가 그리드에서 보여야
 * 편집 박스를 열지 말지 판단할 수 있다).
 */
function previewText(text: string): string {
  return text.replace(/\\[Nn]/g, ' ↵ ').replace(/\\h/g, ' ');
}

function selectMode(e: {ctrlKey: boolean; metaKey: boolean; shiftKey: boolean}) {
  if (e.shiftKey) return 'extend' as const;
  if (e.ctrlKey || e.metaKey) return 'toggle' as const;
  return 'replace' as const;
}

/**
 * Aegisub 식 이벤트 그리드.
 *
 * 행은 읽기 위주다 — 고르고, 시크하고, 오른쪽 버튼으로 줄을 다룬다. 실제 편집은
 * 편집 박스가 맡는다(텍스트 칸만 예외로 그 자리에서 고칠 수 있게 열어 둔다).
 */
export default function EventGrid({
  cues,
  styles = [],
  selectedIds = [],
  activeId = null,
  currentTime = 0,
  labels,
  readOnly = false,
  onSelect,
  onSeek,
  onAdd,
  onInsert,
  onDuplicate,
  onDelete,
  onSetKind,
  onBulkPatch,
  onShiftTimes,
}: EventGridProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  // 재는 쪽은 state(리렌더가 필요하다), 끌어오는 쪽은 ref(직접 쓴다).
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const attachScroll = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setScrollEl(el);
  }, []);
  const [scrollTop, setScrollTop] = useState(0);
  // 보이는 높이는 렌더 중 ref 로 읽지 않고 관찰해 state 로 들고 있는다 — ref 변화는
  // 리렌더를 일으키지 않아 첫 화면이 비어 버린다.
  const [viewport, setViewport] = useState(480);
  const selected = new Set(selectedIds);

  useEffect(() => {
    if (!scrollEl) return;
    const observer = new ResizeObserver(() => setViewport(scrollEl.clientHeight));
    observer.observe(scrollEl);
    return () => observer.disconnect();
  }, [scrollEl]);

  const range = rowWindow(cues.length, scrollTop, viewport);
  const visible = cues.slice(range.start, range.end);

  // 활성 줄이 밖으로 나가면 끌어온다. 키보드 이동·찾기가 화면 밖으로 가면
  // 무엇이 골라졌는지 알 수 없다.
  const activeIndex = activeId ? cues.findIndex(cue => cue.id === activeId) : -1;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || activeIndex < 0) return;
    const next = scrollTopForRow(activeIndex, el.scrollTop, el.clientHeight);
    if (next !== null) el.scrollTop = next;
  }, [activeIndex]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) =>
    setScrollTop(e.currentTarget.scrollTop);

  const moveActive = useCallback(
    (delta: number, extend: boolean) => {
      if (cues.length === 0) return;
      const from = activeIndex < 0 ? 0 : activeIndex;
      const next = Math.max(0, Math.min(cues.length - 1, from + delta));
      onSelect?.(cues[next].id, extend ? 'extend' : 'replace');
    },
    [cues, activeIndex, onSelect]
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // 텍스트를 치는 중이면 방향키는 커서 이동이다.
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActive(1, e.shiftKey);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActive(-1, e.shiftKey);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveActive(-cues.length, e.shiftKey);
    } else if (e.key === 'End') {
      e.preventDefault();
      moveActive(cues.length, e.shiftKey);
    }
  };

  // 오른쪽 버튼은 선택 밖의 줄을 눌렀을 때만 선택을 옮긴다 — 여러 줄을 골라 둔
  // 채로 메뉴를 열면 그 선택 전체가 대상이어야 한다.
  const handleContextMenu = (cue: AssCue) => {
    if (!selected.has(cue.id)) onSelect?.(cue.id, 'replace');
  };

  const menuTarget = activeId ?? selectedIds[0] ?? null;
  const menuIds = selectedIds.length > 0 ? selectedIds : menuTarget ? [menuTarget] : [];
  const allCommented =
    menuIds.length > 0 &&
    menuIds.every(id => cues.find(cue => cue.id === id)?.kind === 'comment');

  return (
    <div className="flex h-full flex-col" data-testid="event-grid">
      <div className="flex shrink-0 items-center gap-2 border-b p-2">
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
        {selectedIds.length > 1 && (
          <span
            className="text-xs text-muted-foreground"
            data-testid="event-grid-selection-count"
          >
            {selectedIds.length} {t.selected}
          </span>
        )}
      </div>

      {cues.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground" data-testid="event-grid-empty">
          {t.empty}
        </p>
      ) : (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              ref={attachScroll}
              className="min-h-0 flex-1 overflow-auto outline-none"
              tabIndex={0}
              onScroll={handleScroll}
              onKeyDown={handleKeyDown}
              data-virtualized={range.paddingTop + range.paddingBottom > 0 || undefined}
            >
              <table className="w-full table-fixed border-collapse text-xs">
                <colgroup>
                  <col className="w-12" />
                  <col className="w-10" />
                  <col className="w-24" />
                  <col className="w-24" />
                  <col className="w-28" />
                  <col className="w-24" />
                  <col className="w-24" />
                  <col className="w-12" />
                  <col />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-muted text-muted-foreground">
                  <tr className="h-7">
                    <th className="px-2 text-right font-medium">{t.index}</th>
                    <th className="px-2 text-right font-medium">{t.layer}</th>
                    <th className="px-2 text-left font-medium">{t.start}</th>
                    <th className="px-2 text-left font-medium">{t.end}</th>
                    <th className="px-2 text-left font-medium">{t.style}</th>
                    <th className="px-2 text-left font-medium">{t.actor}</th>
                    <th className="px-2 text-left font-medium">{t.effect}</th>
                    <th className="px-2 text-right font-medium">{t.cps}</th>
                    <th className="px-2 text-left font-medium">{t.text}</th>
                  </tr>
                </thead>
                <tbody>
                  {range.paddingTop > 0 && (
                    <tr aria-hidden="true" style={{height: range.paddingTop}}>
                      <td colSpan={9} />
                    </tr>
                  )}

                  {visible.map((cue, offset) => {
                    const index = range.start + offset;
                    const playing = currentTime >= cue.start && currentTime < cue.end;
                    const isSelected = selected.has(cue.id);
                    return (
                      <tr
                        key={cue.id}
                        data-testid="event-row"
                        data-selected={isSelected || undefined}
                        data-active={cue.id === activeId || undefined}
                        data-playing={playing || undefined}
                        style={{height: ROW_HEIGHT}}
                        className={cn(
                          'border-b border-border/60 transition-colors',
                          isSelected ? 'bg-accent' : playing && 'bg-accent/40',
                          cue.kind === 'comment' && 'text-muted-foreground',
                          cue.id === activeId && 'outline outline-1 -outline-offset-1'
                        )}
                        onPointerDown={e => onSelect?.(cue.id, selectMode(e))}
                        onDoubleClick={() => onSeek?.(cue.start)}
                        onContextMenu={() => handleContextMenu(cue)}
                      >
                        <td className="truncate px-2 text-right tabular-nums text-muted-foreground">
                          {index + 1}
                        </td>
                        <td className="truncate px-2 text-right tabular-nums">
                          {cue.layer}
                        </td>
                        <td className="truncate px-2 font-mono tabular-nums">
                          {formatAssTime(cue.start * 1000)}
                        </td>
                        <td className="truncate px-2 font-mono tabular-nums">
                          {formatAssTime(cue.end * 1000)}
                        </td>
                        <td className="truncate px-2">{cue.style}</td>
                        <td className="truncate px-2">{cue.name}</td>
                        <td className="truncate px-2">{cue.effect?.name ?? ''}</td>
                        <td
                          className={cn(
                            'truncate px-2 text-right tabular-nums',
                            CPS_CELL[cpsLevel(cueCpsRounded(cue))]
                          )}
                          data-testid="cue-cps"
                          data-cps-level={cpsLevel(cueCpsRounded(cue))}
                        >
                          {cueCpsRounded(cue) ?? ''}
                        </td>
                        <td
                          className={cn(
                            'truncate px-2 font-mono',
                            cue.kind === 'comment' && 'italic'
                          )}
                          data-testid="cue-text"
                        >
                          {previewText(cue.text)}
                        </td>
                      </tr>
                    );
                  })}

                  {range.paddingBottom > 0 && (
                    <tr aria-hidden="true" style={{height: range.paddingBottom}}>
                      <td colSpan={9} />
                    </tr>
                  )}
                </tbody>
              </table>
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
    </div>
  );
}
