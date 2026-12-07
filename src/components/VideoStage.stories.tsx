import VideoStage from '@/components/VideoStage';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'pages/p/videos/subtitles/VideoStage',
  component: VideoStage,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof VideoStage>;

export default meta;
type Story = StoryObj<typeof meta>;

function Fill({label}: {label: string}) {
  return (
    <div className="flex h-full w-full items-center justify-center text-xs text-white/70">
      {label}
    </div>
  );
}

/** 넓고 낮은 자리 — 높이가 제약이라 상자가 가운데로 좁아진다. */
export const Wide: Story = {
  args: {aspect: 16 / 9},
  render: () => (
    <div className="flex h-[220px] w-[760px] rounded-md border">
      <VideoStage aspect={16 / 9}>
        <Fill label="16:9" />
      </VideoStage>
    </div>
  ),
};

/** 좁고 높은 자리 — 폭이 제약이라 상자가 위아래로 여백을 남긴다. */
export const Tall: Story = {
  args: {aspect: 16 / 9},
  render: () => (
    <div className="flex h-[420px] w-[320px] rounded-md border">
      <VideoStage aspect={16 / 9}>
        <Fill label="16:9" />
      </VideoStage>
    </div>
  ),
};

/** 4:3 문서 — 상자도 4:3 이라 도형 좌표가 어긋나지 않는다. */
export const FourThree: Story = {
  args: {aspect: 4 / 3},
  render: () => (
    <div className="flex h-[300px] w-[600px] rounded-md border">
      <VideoStage aspect={4 / 3}>
        <Fill label="4:3" />
      </VideoStage>
    </div>
  ),
};
