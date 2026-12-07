import {useState} from 'react';

import type {ShapeKind} from '@/lib/shapes';

import ShapeDrawMenu from '@/components/ShapeDrawMenu';

import type {Meta, StoryObj} from '@storybook/react-vite';

function MenuHarness({initial = null}: {initial?: ShapeKind | null}) {
  const [tool, setTool] = useState<ShapeKind | null>(initial);
  return <ShapeDrawMenu tool={tool} onToolChange={setTool} />;
}

const meta = {
  title: 'pages/p/videos/SubtitleShapeDrawMenu',
  component: ShapeDrawMenu,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof ShapeDrawMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 고르기 상태. 누르면 도형 메뉴가 열린다. */
export const Idle: Story = {
  render: () => <MenuHarness />,
};

/** 사각형을 그리는 중. 단추를 다시 누르거나 Esc 로 그만둔다. */
export const Drawing: Story = {
  render: () => <MenuHarness initial="rectangle" />,
};
