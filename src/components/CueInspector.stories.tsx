import {useState} from 'react';

import {parseAssDocument} from '@/lib/document';
import type {AssCue} from '@/lib/document';

import CueInspector from '@/components/CueInspector';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Default,나레이터,0000,0000,0000,,{\\i1}기울인 대사{\\i0} 그리고 이어지는 문장
`);

/** 편집 결과가 실제로 보이도록 상태를 들고 있는 하네스. */
function InspectorHarness({cue: initial = DOC.cues[0]}) {
  const [cue, setCue] = useState<AssCue>(initial);

  return (
    <div className="h-[560px] w-[300px] overflow-y-auto rounded-md border">
      <CueInspector
        cue={cue}
        currentTime={2}
        styles={DOC.styles}
        playRes={{width: 1280, height: 720}}
        onChange={patch => setCue(prev => ({...prev, ...patch}))}
      />
      <code className="block break-all p-3 text-[11px] text-muted-foreground">
        {cue.text}
      </code>
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleCueInspector',
  component: CueInspector,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof CueInspector>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 기본 — 한 줄을 고른 상태. */
export const Default: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles},
  render: () => <InspectorHarness />,
};

/** 읽기 빠른 줄 — 읽기 속도 막대가 붉다. */
export const FastCue: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles},
  render: () => <InspectorHarness cue={{...DOC.cues[0], start: 0, end: 0.6}} />,
};

/** 이 줄에만 건 위치와 페이드. "스타일 값으로" 가 태그를 지운다. */
export const PositionedCue: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles},
  render: () => (
    <InspectorHarness
      cue={{...DOC.cues[0], text: '{\\an8\\pos(640,80)\\fad(200,300)}화면 위의 줄'}}
    />
  ),
};

/** \move 로 움직이는 줄 — X · Y 는 읽기 전용이다. */
export const MovingCue: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles},
  render: () => (
    <InspectorHarness
      cue={{...DOC.cues[0], text: '{\\move(100,600,1100,600)}지나가는 줄'}}
    />
  ),
};
