import {useState} from 'react';

import {parseAssDocument} from '@/lib/document';
import {findMatches, isSearchError, type SearchOptions} from '@/lib/search';

import SearchDialog, {type SearchMode} from '@/components/SearchDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,고양이가 지나간다
Dialogue: 0,0:00:04.00,0:00:06.00,Default,,0000,0000,0000,,고양이는 개가 아니다
Dialogue: 0,0:00:07.00,0:00:09.00,Default,,0000,0000,0000,,개가 짖는다
`);

/** 실제 매치 수·정규식 오류가 그대로 보이도록 검색을 실행하는 하네스. */
function SearchHarness({mode = 'find'}: {mode?: SearchMode}) {
  const [options, setOptions] = useState<SearchOptions>({query: '고양이'});
  const result = findMatches(DOC.cues, options);

  return (
    <SearchDialog
      open
      mode={mode}
      matchCount={isSearchError(result) ? 0 : result.matches.length}
      error={isSearchError(result) ? result.message : null}
      onOptionsChange={setOptions}
    />
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleSearchDialog',
  component: SearchDialog,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof SearchDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 찾기 — 바꿀 내용 칸이 없다. */
export const Find: Story = {
  args: {open: true, mode: 'find'},
  render: () => <SearchHarness />,
};

/** 찾아 바꾸기 — 바꾸기·모두 바꾸기가 함께 표시된다. */
export const Replace: Story = {
  args: {open: true, mode: 'replace'},
  render: () => <SearchHarness mode="replace" />,
};
