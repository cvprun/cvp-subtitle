import {useState} from 'react';

import PlayerBar from '@/components/PlayerBar';
import {recordTestPattern} from '@/test/story-media';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 1초 단위로 앞 · 뒤로 간다. */
function seekWhole(video: HTMLVideoElement, direction: 1 | -1) {
  video.currentTime = Math.max(0, Math.floor(video.currentTime) + direction);
}

/** 녹화한 영상과 막대를 함께 그린다. 이전 · 다음 자막은 1초 간격의 가짜 줄로 옮긴다. */
function WithVideo({clip}: {clip: string}) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const jump = (direction: 1 | -1) => {
    if (video) seekWhole(video, direction);
  };
  return (
    <div className="w-[640px] rounded-md border">
      <div ref={setBox} className="aspect-video bg-black">
        <video ref={setVideo} src={clip} className="h-full w-full" playsInline />
      </div>
      <PlayerBar
        video={video}
        fullscreenTarget={box}
        onPreviousCue={() => jump(-1)}
        onNextCue={() => jump(1)}
        className="border-t px-1 py-0.5"
      />
    </div>
  );
}

const meta = {
  title: 'Subtitle/PlayerBar',
  component: PlayerBar,
  args: {video: null},
} satisfies Meta<typeof PlayerBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 영상과 함께. 한 프레임 앞 · 뒤(`,` · `.` 는 편집기의 단축키)와 재생 속도 · 음량 · 전체 화면. */
export const Default: Story = {
  loaders: [async () => ({clip: await recordTestPattern()})],
  render: (_args, {loaded}) => <WithVideo clip={(loaded as {clip: string}).clip} />,
};

/** 영상이 없을 때: 재생 · 음량은 꺼지고 시각은 타임라인의 재생 위치다. */
export const WithoutVideo: Story = {
  args: {currentTime: 3.2, duration: 12, onPreviousCue: () => {}, onNextCue: () => {}},
  render: args => (
    <div className="w-[640px] rounded-md border px-1 py-0.5">
      <PlayerBar {...args} />
    </div>
  ),
};
