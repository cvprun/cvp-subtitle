import {useState} from 'react';

import CueTextEditor, {type CueTextEditorProps} from '@/components/CueTextEditor';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 값을 들고 있는 틀. 고친 글(원문)을 아래에 보인다. */
function Harness(props: CueTextEditorProps) {
  const [value, setValue] = useState(props.value);
  return (
    <div className="grid w-[420px] gap-2">
      <CueTextEditor {...props} value={value} onChange={setValue} />
      <code className="break-all text-[11px] text-muted-foreground">{value}</code>
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleCueTextEditor',
  component: CueTextEditor,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
  render: args => <Harness {...args} />,
} satisfies Meta<typeof CueTextEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 태그가 없는 두 줄. Shift+Enter 가 줄바꿈(`\N`)이다. */
export const Plain: Story = {args: {value: '태그 없는 첫 줄\\N둘째 줄'}};

/** 글 중간의 태그. 칩은 한 글자처럼 지나가고 Backspace 로 통째로 지워진다. */
export const InlineTags: Story = {
  args: {
    value: '{\\b1}굵게{\\b0}, {\\i1}기울여{\\i0}, {\\c&H00FFFF&}노랗게{\\c} 적는다',
  },
};

/** 줄 전체에 걸린 태그(위치 · 페이드). 칩에 올리면 원문이 보인다. */
export const LineTags: Story = {
  args: {value: '{\\an8\\pos(640,80)\\fad(200,200)}화면 위에 뜨는 줄'},
};

/** 원문 보기. 값은 같고 칩만 풀린다. */
export const RawView: Story = {
  args: {value: '{\\b1}굵게{\\b0}, {\\pos(24,300)}글', showRaw: true},
};
