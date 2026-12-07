import fontUrl from '@/assets/fonts/cvp-subtitle-kr.woff2?url';
import {createEmptyAssText} from '@/lib/document';
import type {ShapeTrack} from '@/lib/shapes';
import SubtitleEditor from '@/SubtitleEditor';
import {recordTestPattern} from '@/test/story-media';

import type {Meta, StoryObj} from '@storybook/react-vite';

const SAMPLE_ASS = `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Sign,Arial,32,&H0000FFFF,&H000000FF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,2,0,8,20,20,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.20,0:00:01.80,Default,,0,0,0,,첫 줄입니다
Dialogue: 0,0:00:02.00,0:00:03.50,Default,,0,0,0,,{\\i1}둘째 줄{\\i0}은 기울입니다
Dialogue: 1,0:00:00.00,0:00:04.00,Sign,,0,0,0,,위쪽 안내
Comment: 0,0:00:03.50,0:00:04.00,Default,,0,0,0,,주석 줄
`;

const SHAPES: ShapeTrack[] = [
  {
    id: 'shape_story_rectangle',
    kind: 'rectangle',
    name: 'highlight',
    color: '#ff3b30',
    opacity: 1,
    strokeWidth: 4,
    stepMs: 500,
    layer: 0,
    keyframes: [
      {
        time: 0,
        points: [
          {x: 100, y: 100},
          {x: 400, y: 300},
        ],
      },
      {
        time: 3,
        points: [
          {x: 700, y: 200},
          {x: 1000, y: 400},
        ],
      },
    ],
  },
];

const meta = {
  title: 'Subtitle/SubtitleEditor',
  component: SubtitleEditor,
  parameters: {layout: 'fullscreen'},
  // 재생할 동영상을 스토리를 열 때 녹화한다(4초).
  loaders: [async () => ({clip: await recordTestPattern()})],
  render: (args, {loaded}) => (
    <div style={{height: '100vh', display: 'flex', flexDirection: 'column'}}>
      <SubtitleEditor
        {...args}
        video={args.video === null ? null : {src: (loaded as {clip: string}).clip}}
      />
    </div>
  ),
  args: {
    documentKey: 'story',
    initialAss: SAMPLE_ASS,
    fallbackFontUrl: fontUrl,
    onSave: async () => {
      await new Promise(resolve => setTimeout(resolve, 300));
    },
    headerStart: (
      <span className="truncate text-sm font-medium">test-pattern.webm</span>
    ),
  },
} satisfies Meta<typeof SubtitleEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 도형 트랙(사이드카)과 함께 연다. 도형은 ASS 그림 줄로 구워져 미리보기에 보인다. */
export const WithShapes: Story = {args: {initialShapes: SHAPES}};

/** 빈 자막에서 새로 쓴다. */
export const Empty: Story = {
  args: {
    documentKey: 'empty',
    initialAss: createEmptyAssText({playResX: 1280, playResY: 720}),
  },
};

/** 저장 단추가 없고 "읽기 전용" 을 표시한다. 화면 안의 편집은 막지 않는다. */
export const ReadOnly: Story = {args: {readOnly: true}};

/** 동영상 없이 자막만 고친다. 무대는 문서 좌표계 비의 빈 상자다. */
export const WithoutVideo: Story = {args: {video: null}};

/** host 명령: 도구 메뉴의 구분선 아래에 묶이고, 단축키(Ctrl/⌘+E)로도 돈다. */
export const WithHostCommands: Story = {
  args: {
    commands: [
      {
        id: 'export-srt',
        label: 'SRT 로 내보내기',
        group: '내보내기',
        shortcut: 'Mod+E',
        run: () => console.info('export srt'),
      },
      {id: 'export-vtt', label: 'WebVTT 로 내보내기', group: '내보내기', run: () => {}},
      {id: 'help', label: '도움말', disabled: true, run: () => {}},
    ],
  },
};
