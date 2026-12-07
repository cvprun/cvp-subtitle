import {useState} from 'react';

import {parseAssDocument} from '@/lib/document';
import type {AssCue} from '@/lib/document';

import CueEditBox from '@/components/CueEditBox';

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
function EditBoxHarness({cue: initial = DOC.cues[0], selectionCount = 1}) {
  const [cue, setCue] = useState<AssCue | null>(initial);

  return (
    <div className="h-[360px] w-[560px] overflow-hidden rounded-md border">
      <CueEditBox
        cue={cue}
        styles={DOC.styles}
        selectionCount={selectionCount}
        onChange={patch => setCue(prev => (prev ? {...prev, ...patch} : prev))}
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleCueEditBox',
  component: CueEditBox,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof CueEditBox>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 기본 — 한 줄을 고른 상태. 툴바 버튼이 커서 자리에 태그를 끼운다. */
export const Default: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles},
  render: () => <EditBoxHarness />,
};

/** 선택 없음 — 그리드에서 아무것도 고르지 않은 상태. */
export const NoSelection: Story = {
  args: {cue: null},
  render: () => (
    <div className="h-[360px] w-[560px] overflow-hidden rounded-md border">
      <CueEditBox cue={null} styles={DOC.styles} />
    </div>
  ),
};

/** 여러 줄 선택 — 고쳐지는 것은 활성 줄 하나뿐임을 알려 준다. */
export const MultiSelection: Story = {
  args: {cue: DOC.cues[0], styles: DOC.styles, selectionCount: 4},
  render: () => <EditBoxHarness selectionCount={4} />,
};
