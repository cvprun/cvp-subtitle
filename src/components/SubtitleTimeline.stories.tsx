import {useState} from 'react';

import {parseAssDocument, sortCues} from '@/lib/document';
import type {AssCue} from '@/lib/document';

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

/** 드래그 결과가 실제로 반영되도록 상태를 들고 있는 하네스. */
function TimelineHarness({currentTime = 0}: {currentTime?: number}) {
  const [cues, setCues] = useState<AssCue[]>(DOC.cues);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(currentTime);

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
