import {Fragment} from 'react';

import {Wrench} from 'lucide-react';

import {formatShortcut, type SubtitleEditorCommand} from '@/commands';
import {Button} from '@/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';

export interface ToolsMenuProps {
  /** 편집기의 도구(찾아 바꾸기 · 시간 이동 · 원문 · 단축키). */
  tools: readonly SubtitleEditorCommand[];
  /** host 가 더한 명령. 구분선 아래에 `group` 별로 묶는다. */
  hostCommands?: readonly SubtitleEditorCommand[];
  label?: string;
}

function CommandItem({command}: {command: SubtitleEditorCommand}) {
  return (
    <DropdownMenuItem
      disabled={command.disabled}
      onSelect={() => command.run()}
      data-testid={`tools-${command.id}`}
    >
      {command.label}
      {command.shortcut && (
        <DropdownMenuShortcut>{formatShortcut(command.shortcut)}</DropdownMenuShortcut>
      )}
    </DropdownMenuItem>
  );
}

/** host 명령을 `group` 별로 모은다. 묶음의 순서는 처음 나온 순서다. */
function groupCommands(commands: readonly SubtitleEditorCommand[]) {
  const groups = new Map<string, SubtitleEditorCommand[]>();
  for (const command of commands) {
    const key = command.group ?? '';
    groups.set(key, [...(groups.get(key) ?? []), command]);
  }
  return [...groups.entries()];
}

/** 머리 막대의 "도구" 메뉴. 숨어 있던 기능(찾아 바꾸기 · 시간 이동 · 원문 · 단축키)의 보이는 입구다. */
export default function ToolsMenu({
  tools,
  hostCommands = [],
  label = 'Tools',
}: ToolsMenuProps) {
  return (
    // 항목이 대화상자를 연다. 모달 메뉴가 닫히며 대화상자가 열리면 `<body>` 의 pointer-events 가 풀리지 않는
    // Radix 의 문제가 있어 메뉴는 모달이 아니다.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2"
          data-testid="subtitle-tools"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {tools.map(command => (
          <CommandItem key={command.id} command={command} />
        ))}
        {groupCommands(hostCommands).map(([group, commands]) => (
          <Fragment key={group}>
            <DropdownMenuSeparator />
            {group && <DropdownMenuLabel>{group}</DropdownMenuLabel>}
            {commands.map(command => (
              <CommandItem key={command.id} command={command} />
            ))}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
