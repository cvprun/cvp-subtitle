import {useEffect, useId, useRef, useState, type KeyboardEvent} from 'react';

import {Search} from 'lucide-react';

import {filterCommands, formatShortcut, type EditorCommand} from '@/commands';
import {cn} from '@/ui/cn';
import {Dialog, DialogContent, DialogTitle} from '@/ui/dialog';

export interface CommandPaletteLabels {
  title: string;
  placeholder: string;
  empty: string;
}

const DEFAULT_LABELS: CommandPaletteLabels = {
  title: 'Commands',
  placeholder: 'Type a command name',
  empty: 'No command matches.',
};

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 편집기 명령과 host 명령. 쓸 수 없는 것(`disabled`)은 흐리게 보이고 실행하지 않는다. */
  commands: readonly EditorCommand[];
  /** 묶음 이름(`'cue'` 등)을 보일 글자로. 모르는 묶음(host 의 것)은 그대로 보인다. */
  groupLabels?: Record<string, string>;
  labels?: Partial<CommandPaletteLabels>;
}

/**
 * 명령 찾기(Ctrl/⌘+K). 모든 명령을 이름으로 찾아 실행하는 보조 입구다 — 여기에만 있는 명령은 없다. 글자로 거르고
 * ↑ · ↓ 로 고르고 Enter 로 실행하며, Esc 로 닫는다. 실행은 대화상자가 닫힌 뒤에 한다(다른 대화상자를 여는 명령이 있다).
 */
export default function CommandPalette({
  open,
  onOpenChange,
  commands,
  groupLabels = {},
  labels,
}: CommandPaletteProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[20%] max-w-lg translate-y-0 gap-0 overflow-hidden p-0"
        aria-describedby={undefined}
        data-testid="command-palette"
      >
        <DialogTitle className="sr-only">{t.title}</DialogTitle>
        {/* 열 때마다 새로 그려 찾을 글과 고른 자리를 비운다. */}
        {open && (
          <PaletteBody
            commands={commands}
            groupLabels={groupLabels}
            labels={t}
            onRun={command => {
              onOpenChange(false);
              // 닫힌 다음에 실행한다 — 초점이 돌아간 뒤라야 다른 대화상자 · 글 상자로 갈 수 있다.
              setTimeout(() => command.run(), 0);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PaletteBody({
  commands,
  groupLabels,
  labels: t,
  onRun,
}: {
  commands: readonly EditorCommand[];
  groupLabels: Record<string, string>;
  labels: CommandPaletteLabels;
  onRun: (command: EditorCommand) => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const activeRef = useRef<HTMLLIElement>(null);
  const groupName = (group: string | undefined) =>
    group ? (groupLabels[group] ?? group) : '';
  const shown = filterCommands(commands, query, groupName);
  const index = Math.min(active, Math.max(0, shown.length - 1));

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({block: 'nearest'});
  }, [index, query]);

  const run = (command: EditorCommand | undefined) => {
    if (command && !command.disabled) onRun(command);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (shown.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((index + step + shown.length) % shown.length);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : shown.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(shown[index]);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          autoFocus
          value={query}
          placeholder={t.placeholder}
          aria-label={t.title}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={shown.length > 0 ? `${listId}-${index}` : undefined}
          className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          onChange={e => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          data-testid="command-palette-input"
        />
      </div>
      {shown.length === 0 ? (
        <p
          className="px-3 py-6 text-center text-sm text-muted-foreground"
          data-testid="command-palette-empty"
        >
          {t.empty}
        </p>
      ) : (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.title}
          className="max-h-80 overflow-y-auto p-1"
        >
          {shown.map((command, at) => {
            const current = at === index;
            return (
              <li
                key={`${command.source}:${command.id}`}
                id={`${listId}-${at}`}
                ref={current ? activeRef : undefined}
                role="option"
                aria-selected={current}
                aria-disabled={command.disabled || undefined}
                className={cn(
                  'flex cursor-default items-center gap-3 rounded-sm px-2 py-1.5 text-sm',
                  current && 'bg-accent text-accent-foreground',
                  command.disabled && 'opacity-50'
                )}
                onMouseMove={() => {
                  if (!current) setActive(at);
                }}
                onClick={() => run(command)}
                data-testid={`palette-${command.id}`}
                data-disabled={command.disabled || undefined}
              >
                <span className="min-w-0 flex-1 truncate">{command.label}</span>
                {command.group && (
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {groupName(command.group)}
                  </span>
                )}
                {command.shortcut && (
                  <kbd className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {formatShortcut(command.shortcut)}
                  </kbd>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
