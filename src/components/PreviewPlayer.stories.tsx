import fontUrl from '@/assets/fonts/cvp-subtitle-kr.woff2?url';
import PreviewPlayer from '@/components/PreviewPlayer';
import {recordTestPattern} from '@/test/story-media';

import type {Meta, StoryObj} from '@storybook/react-vite';

const SAMPLE_ASS = `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:02.00,Default,,0,0,0,,처음 2초의 자막
Dialogue: 0,0:00:02.00,0:00:04.00,Default,,0,0,0,,{\\c&H00FFFF&}다음 2초의 자막
`;

const meta = {
  title: 'Subtitle/PreviewPlayer',
  component: PreviewPlayer,
  // 재생할 동영상을 스토리를 열 때 녹화한다(4초).
  loaders: [async () => ({clip: await recordTestPattern()})],
  render: (args, {loaded}) => (
    <div style={{width: 640, aspectRatio: '16 / 9', background: '#000'}}>
      <PreviewPlayer {...args} video={{src: (loaded as {clip: string}).clip}} />
    </div>
  ),
  args: {video: {src: ''}, assText: SAMPLE_ASS, fallbackFontUrl: fontUrl},
} satisfies Meta<typeof PreviewPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 브라우저가 풀지 못하는 주소면 안내 문구를 보인다. */
export const Unsupported: Story = {
  loaders: [],
  render: args => (
    <div style={{width: 640, aspectRatio: '16 / 9', background: '#000'}}>
      <PreviewPlayer {...args} video={{src: 'data:video/mp4;base64,AAAA'}} />
    </div>
  ),
};
