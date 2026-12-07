import {useState} from 'react';

import {createCue, parseAssDocument} from '@/lib/document';
import type {AssCue} from '@/lib/document';

import EventGrid, {type CueSelectMode} from '@/components/EventGrid';

import type {Meta, StoryObj} from '@storybook/react-vite';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Default,나레이터,0000,0000,0000,,첫 번째 자막입니다
Dialogue: 1,0:00:03.00,0:00:07.00,Title,,0000,0000,0000,,겹쳐서 나오는 제목
Dialogue: 0,0:00:09.00,0:00:12.50,Default,,0000,0000,0000,,{\\i1}기울인 대사{\\i0} 그리고 이어지는 긴 문장
Comment: 0,0:00:14.00,0:00:15.00,Default,,0000,0000,0000,,검수 메모 — 이 줄은 렌더되지 않는다
`);

/** 선택·편집이 실제로 반영되도록 상태를 들고 있는 하네스. */
function GridHarness({cues: initial = DOC.cues}: {cues?: AssCue[]}) {
  const [cues, setCues] = useState<AssCue[]>(initial);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const select = (id: string, mode: CueSelectMode) => {
    if (mode === 'toggle') {
      setSelectedIds(prev =>
        prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
      );
    } else if (mode === 'extend') {
      const from = cues.findIndex(cue => cue.id === (activeId ?? id));
      const to = cues.findIndex(cue => cue.id === id);
      const [lo, hi] = [Math.min(from, to), Math.max(from, to)];
      setSelectedIds(cues.slice(lo, hi + 1).map(cue => cue.id));
    } else {
      setSelectedIds([id]);
    }
    setActiveId(id);
  };

  return (
    <div className="h-[420px] w-[900px] overflow-hidden rounded-md border">
      <EventGrid
        cues={cues}
        selectedIds={selectedIds}
        activeId={activeId}
        currentTime={3.5}
        onSelect={select}
        onDelete={ids => setCues(prev => prev.filter(cue => !ids.includes(cue.id)))}
        onSetKind={(ids, kind) =>
          setCues(prev =>
            prev.map(cue => (ids.includes(cue.id) ? {...cue, kind} : cue))
          )
        }
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleEventGrid',
  component: EventGrid,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof EventGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 기본 — 재생 위치의 큐가 강조되고, 주석 줄은 흐리게 표시된다. */
export const Default: Story = {
  args: {cues: DOC.cues},
  render: () => <GridHarness />,
};

/** 빈 트랙 — "직접 작성"으로 만든 직후의 상태. */
export const Empty: Story = {
  args: {cues: []},
  render: () => <GridHarness cues={[]} />,
};

/** 대용량 — 200줄을 넘기면 보이는 행만 그린다. */
export const Virtualized: Story = {
  args: {cues: []},
  render: () => (
    <GridHarness
      cues={Array.from({length: 800}, (_, index) => ({
        ...createCue(DOC, {
          start: index * 2,
          end: index * 2 + 1.8,
          text: `${index + 1}번째 자막 줄`,
        }),
        id: `cue_bulk_${index}`,
      }))}
    />
  ),
};
