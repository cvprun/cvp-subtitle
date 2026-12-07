import {useState} from 'react';

import {
  createShapeTrack,
  putKeyframe,
  removeKeyframe,
  type ShapeTrack,
} from '@/lib/shapes';

import ShapeInspector from '@/components/ShapeInspector';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 키프레임이 여럿인 사각형. 목록이 잘리지 않고 세로로 늘어선다. */
const BOX: ShapeTrack = [2, 3, 4, 5, 6, 7].reduce(
  (track, time) =>
    putKeyframe(track, time, [
      {x: 100 + time * 40, y: 100},
      {x: 400 + time * 40, y: 300},
    ]),
  {
    ...createShapeTrack(
      'rectangle',
      [
        {x: 100, y: 100},
        {x: 400, y: 300},
      ],
      1
    ),
    name: 'highlight',
    color: '#ff3b30',
  }
);

function InspectorHarness({currentTime = 3}: {currentTime?: number}) {
  const [track, setTrack] = useState<ShapeTrack>(BOX);
  const [playhead, setPlayhead] = useState(currentTime);
  return (
    <div className="h-[560px] w-[300px] overflow-y-auto rounded-md border">
      <ShapeInspector
        track={track}
        currentTime={playhead}
        onChange={patch => setTrack(prev => ({...prev, ...patch}))}
        onRemoveKeyframe={time => setTrack(prev => removeKeyframe(prev, time))}
        onSeek={setPlayhead}
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleShapeInspector',
  component: ShapeInspector,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof ShapeInspector>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 재생 위치(3초)에 있는 키프레임이 칠해져 있다. */
export const Default: Story = {
  args: {track: BOX},
  render: () => <InspectorHarness />,
};

/** 읽기 전용. */
export const ReadOnly: Story = {
  args: {track: BOX, readOnly: true},
  render: args => (
    <div className="w-[300px] rounded-md border">
      <ShapeInspector {...args} />
    </div>
  ),
};
