import {useState} from 'react';

import type {EditorCommand} from '@/commands';
import CommandPalette from '@/components/CommandPalette';
import {Button} from '@/ui/button';

import type {Meta, StoryObj} from '@storybook/react-vite';

const run = () => {};
const COMMANDS: EditorCommand[] = [
  {id: 'save', label: '저장', group: 'file', shortcut: 'Mod+S', source: 'editor', run},
  {
    id: 'undo',
    label: '되돌리기',
    group: 'edit',
    shortcut: 'Mod+Z',
    source: 'editor',
    run,
  },
  {id: 'find', label: '찾기', group: 'edit', shortcut: 'Mod+F', source: 'editor', run},
  {id: 'next-cue', label: '다음 자막', group: 'playback', source: 'editor', run},
  {
    id: 'delete-cue',
    label: '줄 삭제',
    group: 'cue',
    source: 'editor',
    disabled: true,
    run,
  },
  {
    id: 'draw-rectangle',
    label: '도형 그리기: 사각형',
    group: 'shape',
    source: 'editor',
    run,
  },
  {
    id: 'help',
    label: '도움말 열기',
    group: '도움말',
    shortcut: 'F1',
    source: 'host',
    run,
  },
];

const GROUPS = {
  file: '파일',
  edit: '편집',
  cue: '자막',
  playback: '재생',
  shape: '도형',
};

/** 단추로 여닫는다(편집기에서는 Ctrl/⌘+K). 쓸 수 없는 명령은 흐리다. */
function Harness() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>명령 찾기</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        commands={COMMANDS}
        groupLabels={GROUPS}
      />
    </>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleCommandPalette',
  component: CommandPalette,
  args: {open: true, onOpenChange: () => {}, commands: COMMANDS},
} satisfies Meta<typeof CommandPalette>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {render: () => <Harness />};
