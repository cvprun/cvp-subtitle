import {useState} from 'react';

import {createShapeTrack, putKeyframe, type ShapeTrack} from '@/lib/shapes';

import ShapePanel from '@/components/ShapePanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const BOX: ShapeTrack = putKeyframe(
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
  },
  4,
  [
    {x: 600, y: 200},
    {x: 900, y: 400},
  ]
);

const DOT: ShapeTrack = {
  ...createShapeTrack('point', [{x: 800, y: 500}], 2),
  name: 'marker',
  color: '#22c55e',
  strokeWidth: 12,
};

function ToolbarHarness({currentTime = 0}: {currentTime?: number}) {
  const [tracks, setTracks] = useState<ShapeTrack[]>([BOX, DOT]);
  const [selectedId, setSelectedId] = useState<string | null>(BOX.id);
  const tool = null;
  const [playhead, setPlayhead] = useState(currentTime);

  return (
    <div className="w-[760px]">
      <ShapePanel
        tracks={tracks}
        selectedId={selectedId}
        tool={tool}
        currentTime={playhead}
        onSelect={setSelectedId}
        onSeek={setPlayhead}
        onTrackChange={(id, patch) =>
          setTracks(list =>
            list.map(track => (track.id === id ? {...track, ...patch} : track))
          )
        }
        onDeleteTrack={id => setTracks(list => list.filter(track => track.id !== id))}
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/ShapePanel',
  component: ToolbarHarness,
  tags: ['autodocs'],
} satisfies Meta<typeof ToolbarHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 플레이헤드가 키프레임 위에 있으면 그 칩이 강조되고 삭제가 열린다. */
export const OnAKeyframe: Story = {
  args: {currentTime: 1},
};

export const Empty: Story = {
  render: () => (
    <div className="w-[760px]">
      <ShapePanel tracks={[]} />
    </div>
  ),
};
