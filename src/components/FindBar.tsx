import {useEffect, useRef, useState} from 'react';

import {ArrowDown, ArrowUp, ChevronRight, Search, X} from 'lucide-react';

import type {SearchField, SearchOptions} from '@/lib/search';
import {Button} from '@/ui/button';
import {Checkbox} from '@/ui/checkbox';
import {cn} from '@/ui/cn';
import Hint from '@/ui/Hint';
import {Input} from '@/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';

export interface FindBarLabels {
  query: string;
  replacement: string;
  field: string;
  fieldText: string;
  fieldActor: string;
  fieldStyle: string;
  fieldEffect: string;
  matchCase: string;
  useRegex: string;
  findNext: string;
  findPrevious: string;
  selectAll: string;
  replace: string;
  replaceAll: string;
  toggleReplace: string;
  close: string;
  noMatches: string;
  matchCount: string;
}

const DEFAULT_LABELS: FindBarLabels = {
  query: 'Find',
  replacement: 'Replace with',
  field: 'In',
  fieldText: 'Text',
  fieldActor: 'Actor',
  fieldStyle: 'Style',
  fieldEffect: 'Effect',
  matchCase: 'Match case',
  useRegex: 'Regular expression',
  findNext: 'Next (Enter)',
  findPrevious: 'Previous (Shift+Enter)',
  selectAll: 'Select all',
  replace: 'Replace',
  replaceAll: 'Replace all',
  toggleReplace: 'Replace',
  close: 'Close (Esc)',
  noMatches: 'No matches',
  matchCount: 'matches',
};

export type FindMode = 'find' | 'replace';

export interface FindBarProps {
  mode?: FindMode;
  /** 지금 조건으로 맞은 줄 수. */
  matchCount?: number;
  /** 활성 줄이 몇 번째 일치인지(1부터). 일치가 아니면 null. */
  matchPosition?: number | null;
  /** 정규식이 잘못됐을 때의 오류 문구. */
  error?: string | null;
  /** 바뀌면 찾기 칸에 다시 초점을 준다(이미 열린 막대를 단축키로 다시 불렀을 때). */
  focusKey?: number;
  labels?: Partial<FindBarLabels>;
  readOnly?: boolean;
  className?: string;
  onModeChange?: (mode: FindMode) => void;
  onClose?: () => void;
  /** 조건이 바뀔 때마다 — 호출자가 매치를 다시 센다. */
  onOptionsChange?: (options: SearchOptions) => void;
  onFindNext?: (backwards: boolean) => void;
  onSelectAll?: () => void;
  onReplace?: (replacement: string) => void;
  onReplaceAll?: (replacement: string) => void;
}

const FIELDS: {value: SearchField; label: keyof FindBarLabels}[] = [
  {value: 'text', label: 'fieldText'},
  {value: 'name', label: 'fieldActor'},
  {value: 'style', label: 'fieldStyle'},
  {value: 'effect', label: 'fieldEffect'},
];

/**
 * 목록 위의 찾기 · 바꾸기 막대. 대화상자가 아니라서 찾는 동안 목록(일치한 줄이 칠해진다)과 미리보기가 보인다.
 * Enter 는 다음, Shift+Enter 는 이전, Esc 는 닫기다. 바꾸기 줄은 펼침 단추나 Ctrl/⌘+H 로 연다.
 */
export default function FindBar({
  mode = 'find',
  matchCount = 0,
  matchPosition = null,
  error = null,
  focusKey = 0,
  labels,
  readOnly = false,
  className,
  onModeChange,
  onClose,
  onOptionsChange,
  onFindNext,
  onSelectAll,
  onReplace,
  onReplaceAll,
}: FindBarProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [field, setField] = useState<SearchField>('text');
  const [matchCase, setMatchCase] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const queryRef = useRef<HTMLInputElement>(null);
  const replacementRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 바꾸기로 불렀으면 찾을 글이 있을 때 바꿀 글 칸으로 간다.
    if (mode === 'replace' && queryRef.current?.value) {
      replacementRef.current?.focus();
      return;
    }
    queryRef.current?.focus({preventScroll: true});
    queryRef.current?.select();
  }, [focusKey, mode]);

  /** 조건 하나가 바뀌면 전체 조건을 다시 올려 보낸다. */
  const push = (patch: Partial<SearchOptions>) => {
    const next: SearchOptions = {query, field, matchCase, useRegex, ...patch};
    if (patch.query !== undefined) setQuery(patch.query);
    if (patch.field !== undefined) setField(patch.field);
    if (patch.matchCase !== undefined) setMatchCase(patch.matchCase);
    if (patch.useRegex !== undefined) setUseRegex(patch.useRegex);
    onOptionsChange?.(next);
  };

  const canSearch = query !== '' && !error && matchCount > 0;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
    } else if (e.key === 'Enter' && e.currentTarget === queryRef.current) {
      e.preventDefault();
      if (canSearch) onFindNext?.(e.shiftKey);
    } else if (e.key === 'Enter' && e.currentTarget === replacementRef.current) {
      e.preventDefault();
      if (canSearch && !readOnly) onReplace?.(replacement);
    }
  };

  const status = error ? (
    <span className="text-destructive" title={error}>
      {error}
    </span>
  ) : query === '' ? null : matchCount === 0 ? (
    <span>{t.noMatches}</span>
  ) : matchPosition ? (
    <span>
      {matchPosition}/{matchCount}
    </span>
  ) : (
    <span>
      {matchCount} {t.matchCount}
    </span>
  );

  return (
    <div
      className={cn('grid gap-1.5 border-b bg-muted/40 p-2', className)}
      role="search"
      data-testid="find-bar"
      data-mode={mode}
    >
      <div className="flex items-center gap-1">
        <Hint label={t.toggleReplace}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-6 shrink-0"
            aria-label={t.toggleReplace}
            aria-expanded={mode === 'replace'}
            onClick={() => onModeChange?.(mode === 'replace' ? 'find' : 'replace')}
            data-testid="search-toggle-replace"
          >
            <ChevronRight
              className={cn(
                'h-4 w-4 transition-transform',
                mode === 'replace' && 'rotate-90'
              )}
              aria-hidden="true"
            />
          </Button>
        </Hint>
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={queryRef}
            value={query}
            aria-label={t.query}
            placeholder={t.query}
            className="h-7 pl-7 pr-16 text-xs"
            data-testid="search-query"
            onChange={e => push({query: e.target.value})}
            onKeyDown={onKeyDown}
          />
          <span
            className="pointer-events-none absolute right-2 top-1/2 max-w-14 -translate-y-1/2 truncate text-[11px] tabular-nums text-muted-foreground"
            aria-live="polite"
            data-testid="search-status"
          >
            {status}
          </span>
        </div>
        <Hint label={t.findPrevious}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            disabled={!canSearch}
            aria-label={t.findPrevious}
            data-testid="search-previous"
            onClick={() => onFindNext?.(true)}
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
        <Hint label={t.findNext}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            disabled={!canSearch}
            aria-label={t.findNext}
            data-testid="search-next"
            onClick={() => onFindNext?.(false)}
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
        <Hint label={t.close}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            aria-label={t.close}
            data-testid="search-close"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Hint>
      </div>

      {mode === 'replace' && (
        <div className="flex items-center gap-1 pl-7">
          <Input
            ref={replacementRef}
            value={replacement}
            disabled={readOnly}
            aria-label={t.replacement}
            placeholder={t.replacement}
            className="h-7 min-w-0 flex-1 text-xs"
            data-testid="search-replacement"
            onChange={e => setReplacement(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!canSearch || readOnly}
            data-testid="search-replace"
            onClick={() => onReplace?.(replacement)}
          >
            {t.replace}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!canSearch || readOnly}
            data-testid="search-replace-all"
            onClick={() => onReplaceAll?.(replacement)}
          >
            {t.replaceAll}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-[11px]">
        <Select
          value={field}
          onValueChange={value => push({field: value as SearchField})}
        >
          <SelectTrigger
            className="h-6 w-auto gap-1 px-2 text-[11px]"
            aria-label={t.field}
            data-testid="search-field"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FIELDS.map(item => (
              <SelectItem key={item.value} value={item.value}>
                {t[item.label]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1">
          <Checkbox
            checked={matchCase}
            aria-label={t.matchCase}
            data-testid="search-match-case"
            onCheckedChange={checked => push({matchCase: checked === true})}
          />
          {t.matchCase}
        </label>
        <label className="flex items-center gap-1">
          <Checkbox
            checked={useRegex}
            aria-label={t.useRegex}
            data-testid="search-use-regex"
            onCheckedChange={checked => push({useRegex: checked === true})}
          />
          {t.useRegex}
        </label>
        <button
          type="button"
          className="ml-auto text-primary hover:underline disabled:pointer-events-none disabled:opacity-50"
          disabled={!canSearch}
          onClick={onSelectAll}
          data-testid="search-select-all"
        >
          {t.selectAll}
        </button>
      </div>
    </div>
  );
}
