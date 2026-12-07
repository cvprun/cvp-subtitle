import {useState} from 'react';

import {parseAssDocument, sortCues} from '@/lib/document';
import type {AssCue} from '@/lib/document';
import {
  createShapeTrack,
  moveKeyframe,
  putKeyframe,
  removeKeyframe,
  shiftTrack,
  type ShapeTrack,
} from '@/lib/shapes';

import SubtitleTimeline from '@/components/SubtitleTimeline';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Default,,0000,0000,0000,,첫 번째 자막
Dialogue: 0,0:00:03.00,0:00:07.00,Default,,0000,0000,0000,,겹쳐서 나오는 자막
Dialogue: 0,0:00:09.00,0:00:12.50,Default,,0000,0000,0000,,세 번째 자막
Comment: 0,0:00:14.00,0:00:15.00,Default,,0000,0000,0000,,검수 메모
`);

const SHAPES: ShapeTrack[] = [
  [5, 8].reduce(
    (track, time) =>
      putKeyframe(track, time, [
        {x: 100 + time * 20, y: 100},
        {x: 300 + time * 20, y: 200},
      ]),
    {
      ...createShapeTrack(
        'rectangle',
        [
          {x: 100, y: 100},
          {x: 300, y: 200},
        ],
        2
      ),
      name: 'highlight',
      color: '#ff3b30',
    }
  ),
  {
    ...createShapeTrack('point', [{x: 800, y: 500}], 10),
    name: 'marker',
    color: '#22c55e',
  },
];

/** 드래그 결과가 실제로 반영되도록 상태를 들고 있는 하네스. */
function TimelineHarness({
  currentTime = 0,
  withShapes = false,
}: {
  currentTime?: number;
  withShapes?: boolean;
}) {
  const [cues, setCues] = useState<AssCue[]>(DOC.cues);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shapeId, setShapeId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(currentTime);
  const [tracks, setTracks] = useState<ShapeTrack[]>(SHAPES);
  const change = (id: string, edit: (track: ShapeTrack) => ShapeTrack) =>
    setTracks(list => list.map(track => (track.id === id ? edit(track) : track)));

  return (
    <div className="w-[760px] overflow-hidden rounded-md border">
      <SubtitleTimeline
        cues={cues}
        duration={20}
        currentTime={playhead}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onSeek={setPlayhead}
        onCommit={(id, times) =>
          setCues(list =>
            sortCues(list.map(cue => (cue.id === id ? {...cue, ...times} : cue)))
          )
        }
        shapeTracks={withShapes ? tracks : undefined}
        selectedShapeId={shapeId}
        onSelectShape={setShapeId}
        onMoveShapeKeyframe={(id, from, to) =>
          change(id, t => moveKeyframe(t, from, to))
        }
        onShiftShapeTrack={(id, delta) => change(id, t => shiftTrack(t, delta))}
        onRemoveShapeKeyframe={(id, time) => change(id, t => removeKeyframe(t, time))}
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/SubtitleTimeline',
  component: TimelineHarness,
  tags: ['autodocs'],
} satisfies Meta<typeof TimelineHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 겹치는 두 큐가 서로 다른 레인에 쌓인다. 블록은 끌어 옮기고 양끝으로 늘린다. */
export const Default: Story = {};

export const WithPlayhead: Story = {
  args: {currentTime: 5},
};

/**
 * 자막 레인 아래 도형 레인: 막대는 첫 키프레임부터 끝 키프레임까지, ◆ 는 키프레임마다. ◆ 를 끌면 그 키프레임이, 막대를
 * 끌면 트랙 전체가 옮겨진다(Esc 로 물린다). ◆ 에 초점을 두고 ← · → 로 옮기고 Delete 로 지운다.
 */
export const WithShapes: Story = {
  args: {currentTime: 5, withShapes: true},
};

export const ReadOnly: Story = {
  render: () => (
    <div className="w-[760px] overflow-hidden rounded-md border">
      <SubtitleTimeline cues={DOC.cues} duration={20} currentTime={2} readOnly />
    </div>
  ),
};

export const Empty: Story = {
  render: () => (
    <div className="w-[760px] overflow-hidden rounded-md border">
      <SubtitleTimeline cues={[]} duration={20} />
    </div>
  ),
};
