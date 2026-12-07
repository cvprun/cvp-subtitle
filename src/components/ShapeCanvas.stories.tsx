import {useState} from 'react';

import {createShapeTrack, putKeyframe, type ShapeTrack} from '@/lib/shapes';
import type {ShapeKind, ShapePoint} from '@/lib/shapes';

import ShapeCanvas from '@/components/ShapeCanvas';

import type {Meta, StoryObj} from '@storybook/react-vite';

const PLAY_RES = {width: 1920, height: 1080};

const MOVING_BOX: ShapeTrack = putKeyframe(
  {
    ...createShapeTrack(
      'rectangle',
      [
        {x: 200, y: 200},
        {x: 600, y: 500},
      ],
      0
    ),
    color: '#ff3b30',
    opacity: 0.6,
  },
  4,
  [
    {x: 1100, y: 400},
    {x: 1500, y: 700},
  ]
);

const ARROW: ShapeTrack = {
  ...createShapeTrack(
    'polyline',
    [
      {x: 300, y: 800},
      {x: 700, y: 700},
      {x: 1100, y: 850},
    ],
    0
  ),
  color: '#22d3ee',
  strokeWidth: 10,
};

function CanvasHarness({
  currentTime = 2,
  tool = null,
}: {
  currentTime?: number;
  tool?: ShapeKind | null;
}) {
  const [tracks, setTracks] = useState<ShapeTrack[]>([MOVING_BOX, ARROW]);
  const [selectedId, setSelectedId] = useState<string | null>(MOVING_BOX.id);

  return (
    <div className="relative aspect-video w-[720px] overflow-hidden rounded-md bg-slate-800">
      <ShapeCanvas
        tracks={tracks}
        playRes={PLAY_RES}
        currentTime={currentTime}
        selectedId={selectedId}
        tool={tool}
        onSelect={setSelectedId}
        onCreate={(kind: ShapeKind, points: ShapePoint[]) =>
          setTracks(list => [...list, createShapeTrack(kind, points, currentTime)])
        }
        onVertices={(trackId, points) =>
          setTracks(list =>
            list.map(track =>
              track.id === trackId ? putKeyframe(track, currentTime, points) : track
            )
          )
        }
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/ShapeCanvas',
  component: CanvasHarness,
  tags: ['autodocs'],
} satisfies Meta<typeof CanvasHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 사각형이 두 키프레임 사이를 지나는 중간 지점. 정점 핸들을 끌면 키가 기록된다. */
export const Default: Story = {};

export const AtTheFirstKeyframe: Story = {
  args: {currentTime: 0},
};

/** 도구를 켜면 새 도형을 그리는 모드가 된다. */
export const DrawingPolygon: Story = {
  args: {tool: 'polygon'},
};
