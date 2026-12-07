import {useState} from 'react';

import {parseAssDocument} from '@/lib/document';
import type {AssStyle} from '@/lib/document';

import StyleEditor from '@/components/StyleEditor';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H0000FFFF,&H000000FF,&H00202020,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1
Style: Note,Consolas,36,&H00CCCCCC,&H000000FF,&H00000000,&H80000000,0,-1,0,0,100,100,0,0,3,1,0,7,20,20,20,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`);

function StyleEditorHarness({usage}: {usage?: Record<string, number>}) {
  const [styles, setStyles] = useState<AssStyle[]>(DOC.styles);

  return (
    <div className="h-[520px] w-[820px] overflow-hidden rounded-md border">
      <StyleEditor
        styles={styles}
        usage={usage}
        onChange={(style, previousName) =>
          setStyles(list => {
            const target = previousName ?? style.Name;
            return list.some(item => item.Name === target)
              ? list.map(item => (item.Name === target ? style : item))
              : [...list, style];
          })
        }
        onDelete={name => setStyles(list => list.filter(item => item.Name !== name))}
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/subtitles/StyleEditor',
  component: StyleEditorHarness,
  tags: ['autodocs'],
} satisfies Meta<typeof StyleEditorHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 사용 중인 큐 수를 보여 주면 지우기 전에 영향 범위를 알 수 있다. */
export const WithUsageCounts: Story = {
  args: {usage: {Default: 42, Title: 3}},
};

export const ReadOnly: Story = {
  render: () => (
    <div className="h-[520px] w-[820px] overflow-hidden rounded-md border">
      <StyleEditor styles={DOC.styles} readOnly />
    </div>
  ),
};
