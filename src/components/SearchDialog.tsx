import {useState} from 'react';

import {ArrowDown, ArrowUp} from 'lucide-react';

import {Button} from '@/ui/button';
import {Checkbox} from '@/ui/checkbox';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import type {SearchField, SearchOptions} from '@/lib/search';

export interface SearchDialogLabels {
  findTitle: string;
  replaceTitle: string;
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
  close: string;
  noMatches: string;
  matchCount: string;
}

const DEFAULT_LABELS: SearchDialogLabels = {
  findTitle: 'Find',
  replaceTitle: 'Find and replace',
  query: 'Find',
  replacement: 'Replace with',
  field: 'In',
  fieldText: 'Text',
  fieldActor: 'Actor',
  fieldStyle: 'Style',
  fieldEffect: 'Effect',
  matchCase: 'Match case',
  useRegex: 'Regular expression',
  findNext: 'Next',
  findPrevious: 'Previous',
  selectAll: 'Select all',
  replace: 'Replace',
  replaceAll: 'Replace all',
  close: 'Close',
  noMatches: 'No matches.',
  matchCount: 'matches',
};

export type SearchMode = 'find' | 'replace';

export interface SearchDialogProps {
  open?: boolean;
  mode?: SearchMode;
  /** 지금 조건으로 맞은 줄 수. 호출자가 계산해 넘긴다. */
  matchCount?: number;
  /** 정규식이 잘못됐을 때의 오류 문구. */
  error?: string | null;
  labels?: Partial<SearchDialogLabels>;
  readOnly?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 조건이 바뀔 때마다 — 호출자가 매치를 다시 센다. */
  onOptionsChange?: (options: SearchOptions) => void;
  onFindNext?: (backwards: boolean) => void;
  onSelectAll?: () => void;
  onReplace?: (replacement: string) => void;
  onReplaceAll?: (replacement: string) => void;
}

const FIELDS: {value: SearchField; label: keyof SearchDialogLabels}[] = [
  {value: 'text', label: 'fieldText'},
  {value: 'name', label: 'fieldActor'},
  {value: 'style', label: 'fieldStyle'},
  {value: 'effect', label: 'fieldEffect'},
];

/**
 * 찾기·바꾸기.
 *
 * 다이얼로그가 그리드를 가리지 않도록 화면 위쪽에 붙여 두고, 찾을 때마다 닫지
 * 않는다 — Aegisub 처럼 열어 둔 채로 다음 매치를 계속 짚어 나간다.
 */
export default function SearchDialog({
  open = false,
  mode = 'find',
  matchCount = 0,
  error = null,
  labels,
  readOnly = false,
  onOpenChange,
  onOptionsChange,
  onFindNext,
  onSelectAll,
  onReplace,
  onReplaceAll,
}: SearchDialogProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [field, setField] = useState<SearchField>('text');
  const [matchCase, setMatchCase] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  /** 조건 하나가 바뀌면 전체 조건을 다시 올려 보낸다. */
  const push = (patch: Partial<SearchOptions>) => {
    const next: SearchOptions = {query, field, matchCase, useRegex, ...patch};
    if (patch.query !== undefined) setQuery(patch.query);
    if (patch.field !== undefined) setField(patch.field);
    if (patch.matchCase !== undefined) setMatchCase(patch.matchCase);
    if (patch.useRegex !== undefined) setUseRegex(patch.useRegex);
    onOptionsChange?.(next);
  };

  const canSearch = query !== '' && !error;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // 위쪽에 붙여 아래쪽 그리드를 가리지 않는다.
        className="top-24 max-w-lg translate-y-0"
        data-testid="search-dialog"
      >
        <DialogHeader>
          <DialogTitle>{mode === 'replace' ? t.replaceTitle : t.findTitle}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="search-query">
              {t.query}
            </Label>
            <Input
              id="search-query"
              autoFocus
              value={query}
              aria-label={t.query}
              data-testid="search-query"
              onChange={e => push({query: e.target.value})}
              onKeyDown={e => {
                if (e.key === 'Enter' && canSearch) onFindNext?.(e.shiftKey);
              }}
            />
          </div>

          {mode === 'replace' && (
            <div className="space-y-1">
              <Label className="text-xs" htmlFor="search-replacement">
                {t.replacement}
              </Label>
              <Input
                id="search-replacement"
                value={replacement}
                disabled={readOnly}
                aria-label={t.replacement}
                data-testid="search-replacement"
                onChange={e => setReplacement(e.target.value)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Label className="text-xs text-muted-foreground">{t.field}</Label>
              <Select
                value={field}
                onValueChange={value => push({field: value as SearchField})}
              >
                <SelectTrigger
                  className="h-8 w-28"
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
            </div>

            <label className="flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={matchCase}
                aria-label={t.matchCase}
                data-testid="search-match-case"
                onCheckedChange={checked => push({matchCase: checked === true})}
              />
              {t.matchCase}
            </label>

            <label className="flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={useRegex}
                aria-label={t.useRegex}
                data-testid="search-use-regex"
                onCheckedChange={checked => push({useRegex: checked === true})}
              />
              {t.useRegex}
            </label>
          </div>

          <p className="text-xs" data-testid="search-status">
            {error ? (
              <span className="text-destructive">{error}</span>
            ) : query === '' ? null : matchCount === 0 ? (
              <span className="text-muted-foreground">{t.noMatches}</span>
            ) : (
              <span className="text-muted-foreground">
                {matchCount} {t.matchCount}
              </span>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canSearch}
              aria-label={t.findPrevious}
              data-testid="search-previous"
              onClick={() => onFindNext?.(true)}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!canSearch}
              data-testid="search-next"
              onClick={() => onFindNext?.(false)}
            >
              <ArrowDown className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {t.findNext}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canSearch}
              data-testid="search-select-all"
              onClick={onSelectAll}
            >
              {t.selectAll}
            </Button>

            {mode === 'replace' && (
              <>
                <span className="mx-1 h-5 w-px bg-border" />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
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
                  disabled={!canSearch || readOnly}
                  data-testid="search-replace-all"
                  onClick={() => onReplaceAll?.(replacement)}
                >
                  {t.replaceAll}
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
