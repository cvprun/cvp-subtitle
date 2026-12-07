import FindBar from '@/components/FindBar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'pages/p/videos/SubtitleFindBar',
  component: FindBar,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
  decorators: [
    Story => (
      <div className="w-[360px] rounded-md border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FindBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 찾기 줄만. 찾을 글을 치면 일치 수가 오른쪽에 보인다. */
export const Find: Story = {args: {mode: 'find', matchCount: 3, matchPosition: 1}};

/** 바꾸기 줄까지 펼친 것(Ctrl/⌘+H). */
export const Replace: Story = {args: {mode: 'replace', matchCount: 3}};

/** 정규식이 잘못됐다. */
export const BrokenPattern: Story = {args: {mode: 'find', error: 'Unterminated group'}};
