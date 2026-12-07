import {useState} from 'react';

import {parseAssDocument} from '@/lib/document';
import type {AssDocument} from '@/lib/document';

import RawTextEditor from '@/components/RawTextEditor';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
Title: Sample
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,첫 번째 자막
Dialogue: 0,0:00:04.00,0:00:06.00,Default,,0000,0000,0000,,{\\b1}굵게{\\b0} 그리고 {\\i1}기울임{\\i0}
Comment: 0,0:00:06.00,0:00:07.00,Default,,0000,0000,0000,,검수 메모
`);

function RawEditorHarness() {
  const [doc, setDoc] = useState<AssDocument>(DOC);

  return (
    <div className="h-[520px] w-[820px] overflow-hidden rounded-md border">
      <RawTextEditor doc={doc} height="420px" onApply={setDoc} />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/RawTextEditor',
  component: RawEditorHarness,
  tags: ['autodocs'],
} satisfies Meta<typeof RawEditorHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 원문을 고치고 "적용"을 눌러야 문서 모델로 넘어간다. */
export const Default: Story = {};

export const ReadOnly: Story = {
  render: () => (
    <div className="h-[520px] w-[820px] overflow-hidden rounded-md border">
      <RawTextEditor doc={DOC} height="420px" readOnly />
    </div>
  ),
};
