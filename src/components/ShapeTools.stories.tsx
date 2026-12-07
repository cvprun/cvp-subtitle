import {useState} from 'react';

import type {ShapeKind} from '@/lib/shapes';

import ShapeTools from '@/components/ShapeTools';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 실제 자리처럼 비디오 왼쪽에 세워 둔다 — 도구를 골라도 폭이 변하지 않는다. */
function ToolsHarness({readOnly = false}: {readOnly?: boolean}) {
  const [tool, setTool] = useState<ShapeKind | null>(null);

  return (
    <div className="flex h-[260px] w-[520px] overflow-hidden rounded-md border">
      <ShapeTools
        tool={tool}
        readOnly={readOnly}
        className="border-r"
        onToolChange={setTool}
      />
      <div className="flex flex-1 items-center justify-center bg-black text-xs text-white/70">
        {tool ? `drawing: ${tool}` : 'preview'}
      </div>
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/ShapeTools',
  component: ShapeTools,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof ShapeTools>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 기본 — 선택 도구가 눌린 상태. */
export const Default: Story = {
  args: {},
  render: () => <ToolsHarness />,
};

/** 도형 도구를 고른 상태 — 눌린 버튼만 강조된다. */
export const Armed: Story = {
  args: {tool: 'rectangle'},
  render: () => (
    <div className="flex h-[260px] w-[520px] overflow-hidden rounded-md border">
      <ShapeTools tool="rectangle" className="border-r" />
      <div className="flex flex-1 items-center justify-center bg-black text-xs text-white/70">
        drawing: rectangle
      </div>
    </div>
  ),
};

/** 읽기 전용 — 편집 권한이 없을 때. */
export const ReadOnly: Story = {
  args: {readOnly: true},
  render: () => <ToolsHarness readOnly />,
};
