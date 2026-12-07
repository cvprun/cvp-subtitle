import {useState} from 'react';

import {Button} from '@/ui/button';

import ShiftTimesDialog from '@/components/ShiftTimesDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 다이얼로그는 열려 있어야 보인다 — 여는 버튼과 함께 둔다. */
function DialogHarness({selectionCount = 0}: {selectionCount?: number}) {
  const [open, setOpen] = useState(true);
  const [applied, setApplied] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <Button type="button" onClick={() => setOpen(true)}>
        Shift times
      </Button>
      {applied && <p className="text-sm text-muted-foreground">{applied}</p>}
      <ShiftTimesDialog
        open={open}
        selectionCount={selectionCount}
        onOpenChange={setOpen}
        onApply={(delta, scope, field) =>
          setApplied(`${delta.toFixed(2)}s · ${scope} · ${field}`)
        }
      />
    </div>
  );
}

const meta = {
  title: 'pages/p/videos/SubtitleShiftTimesDialog',
  component: ShiftTimesDialog,
  tags: ['autodocs'],
  parameters: {layout: 'centered'},
} satisfies Meta<typeof ShiftTimesDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 선택 없음 — "선택한 행" 대상을 고를 수 없다. */
export const NoSelection: Story = {
  args: {open: true},
  render: () => <DialogHarness />,
};

/** 여러 줄 선택 — 대상 버튼에 줄 수가 붙는다. */
export const WithSelection: Story = {
  args: {open: true, selectionCount: 12},
  render: () => <DialogHarness selectionCount={12} />,
};
