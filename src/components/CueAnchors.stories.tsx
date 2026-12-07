import {useState} from 'react';

import CueAnchors from '@/components/CueAnchors';
import {parseAssDocument, type AssCue} from '@/lib/document';
import {setPositionTag} from '@/lib/tags';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,30,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,아래 가운데 줄
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,{\\pos(240,160)}찍어 둔 자리
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,{\\move(900,500,1100,500)}움직이는 줄
`);

/** 검은 상자 위의 손잡이. 고른 줄(◆)을 끌거나 화살표 키로 옮기면 그 줄의 글이 아래에 보인다. */
function Harness() {
  const [cues, setCues] = useState<AssCue[]>(DOC.cues);
  const [selectedId, setSelectedId] = useState<string | null>(DOC.cues[0].id);
  const selected = cues.find(cue => cue.id === selectedId);
  return (
    <div className="grid w-[640px] gap-2">
      <div className="relative aspect-video bg-black">
        <CueAnchors
          cues={cues}
          styles={DOC.styles}
          playRes={{width: 1280, height: 720}}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onMove={(id, position) =>
            setCues(list =>
              list.map(cue =>
                cue.id === id ? {...cue, text: setPositionTag(cue.text, position)} : cue
              )
            )
          }
        />
      </div>
      <code className="text-xs text-muted-foreground">{selected?.text}</code>
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleCueAnchors',
  component: CueAnchors,
  parameters: {layout: 'centered'},
  args: {cues: DOC.cues, playRes: {width: 1280, height: 720}},
} satisfies Meta<typeof CueAnchors>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 정렬로 놓인 줄 · `\pos` 의 줄 · `\move` 의 줄(점선, 옮기지 않는다). Shift 를 누르고 끌면 한 축으로만 움직인다. */
export const Default: Story = {render: () => <Harness />};
