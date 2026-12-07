import {parseAssDocument} from '@/lib/document';

import MultiInspector from '@/components/MultiInspector';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`);

const meta = {
  title: 'pages/p/videos/SubtitleMultiInspector',
  component: MultiInspector,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
  decorators: [
    Story => (
      <div className="w-[300px] rounded-md border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MultiInspector>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 세 줄을 골랐고 모두 같은 스타일이다. */
export const Default: Story = {
  args: {count: 3, styles: DOC.styles, commonStyle: 'Default'},
};

/** 스타일이 섞여 있고 모두 주석이다. */
export const MixedComments: Story = {
  args: {count: 5, styles: DOC.styles, commonStyle: null, allCommented: true},
};
