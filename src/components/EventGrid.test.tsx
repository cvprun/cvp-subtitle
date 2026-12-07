import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {createCue, parseAssDocument} from '@/lib/document';
import type {AssCue} from '@/lib/document';

import EventGrid from '@/components/EventGrid';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Default,나레이터,0000,0000,0000,,첫 줄
Dialogue: 2,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,둘째 줄
Comment: 0,0:00:09.00,0:00:10.00,Default,,0000,0000,0000,,검수 메모
`);

const CUES = DOC.cues;

function rows() {
  return screen.getAllByTestId('event-row');
}

describe('EventGrid', () => {
  it('lists every cue with its timing and metadata', () => {
    render(<EventGrid cues={CUES} />);
    expect(rows()).toHaveLength(3);

    const [first] = rows();
    expect(first).toHaveTextContent('0:00:01.00');
    expect(first).toHaveTextContent('0:00:04.00');
    expect(first).toHaveTextContent('나레이터');
    // 표시 번호는 시간순 위치다.
    expect(first).toHaveTextContent('1');
    // 레이어는 그대로 보여 준다 — 겹치는 자막을 읽어내는 유일한 단서다.
    expect(rows()[1]).toHaveTextContent('2');
  });

  it('shows an empty state instead of a header-only table', () => {
    render(<EventGrid cues={[]} />);
    expect(screen.getByTestId('event-grid-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('event-row')).not.toBeInTheDocument();
  });

  it('marks comment rows apart from dialogue', () => {
    render(<EventGrid cues={CUES} />);
    expect(rows()[2].className).toContain('text-muted-foreground');
  });

  it('highlights the cue under the playhead', () => {
    render(<EventGrid cues={CUES} currentTime={6} />);
    expect(rows()[1]).toHaveAttribute('data-playing');
    expect(rows()[0]).not.toHaveAttribute('data-playing');
  });

  it('reports plain, toggle and range clicks apart', () => {
    const onSelect = vi.fn();
    render(<EventGrid cues={CUES} onSelect={onSelect} />);

    fireEvent.pointerDown(rows()[0]);
    expect(onSelect).toHaveBeenLastCalledWith(CUES[0].id, 'replace');

    fireEvent.pointerDown(rows()[1], {ctrlKey: true});
    expect(onSelect).toHaveBeenLastCalledWith(CUES[1].id, 'toggle');

    fireEvent.pointerDown(rows()[2], {shiftKey: true});
    expect(onSelect).toHaveBeenLastCalledWith(CUES[2].id, 'extend');
  });

  it('seeks on a double click, not on a single one', async () => {
    const onSeek = vi.fn();
    render(<EventGrid cues={CUES} onSeek={onSeek} />);

    fireEvent.pointerDown(rows()[1]);
    expect(onSeek).not.toHaveBeenCalled();

    await userEvent.dblClick(rows()[1]);
    expect(onSeek).toHaveBeenCalledWith(CUES[1].start);
  });

  it('moves the active row with the arrow keys', () => {
    const onSelect = vi.fn();
    render(
      <EventGrid
        cues={CUES}
        activeId={CUES[0].id}
        selectedIds={[CUES[0].id]}
        onSelect={onSelect}
      />
    );

    fireEvent.keyDown(screen.getByTestId('event-grid').querySelector('[tabindex]')!, {
      key: 'ArrowDown',
    });
    expect(onSelect).toHaveBeenLastCalledWith(CUES[1].id, 'replace');
  });

  it('extends the selection with shift plus arrow keys', () => {
    const onSelect = vi.fn();
    render(
      <EventGrid
        cues={CUES}
        activeId={CUES[0].id}
        selectedIds={[CUES[0].id]}
        onSelect={onSelect}
      />
    );

    fireEvent.keyDown(screen.getByTestId('event-grid').querySelector('[tabindex]')!, {
      key: 'ArrowDown',
      shiftKey: true,
    });
    expect(onSelect).toHaveBeenLastCalledWith(CUES[1].id, 'extend');
  });

  it('counts a multi-row selection in the toolbar', () => {
    const {rerender} = render(<EventGrid cues={CUES} selectedIds={[CUES[0].id]} />);
    expect(screen.queryByTestId('event-grid-selection-count')).not.toBeInTheDocument();

    rerender(<EventGrid cues={CUES} selectedIds={[CUES[0].id, CUES[1].id]} />);
    expect(screen.getByTestId('event-grid-selection-count')).toHaveTextContent('2');
  });

  it('acts on the whole selection from the context menu', async () => {
    const onDelete = vi.fn();
    render(
      <EventGrid
        cues={CUES}
        selectedIds={[CUES[0].id, CUES[1].id]}
        activeId={CUES[1].id}
        onDelete={onDelete}
      />
    );

    fireEvent.contextMenu(rows()[1]);
    await userEvent.click(await screen.findByTestId('event-delete'));
    expect(onDelete).toHaveBeenCalledWith([CUES[0].id, CUES[1].id]);
  });

  it('moves the selection when the menu opens outside it', () => {
    const onSelect = vi.fn();
    render(<EventGrid cues={CUES} selectedIds={[CUES[0].id]} onSelect={onSelect} />);

    fireEvent.contextMenu(rows()[2]);
    expect(onSelect).toHaveBeenCalledWith(CUES[2].id, 'replace');
  });

  it('offers the reverse label once every selected row is a comment', async () => {
    render(<EventGrid cues={CUES} selectedIds={[CUES[2].id]} activeId={CUES[2].id} />);

    fireEvent.contextMenu(rows()[2]);
    expect(await screen.findByTestId('event-toggle-comment')).toHaveTextContent(
      'Make dialogue'
    );
  });

  it('inserts around the active row', async () => {
    const onInsert = vi.fn();
    render(
      <EventGrid
        cues={CUES}
        selectedIds={[CUES[1].id]}
        activeId={CUES[1].id}
        onInsert={onInsert}
      />
    );

    fireEvent.contextMenu(rows()[1]);
    await userEvent.click(await screen.findByTestId('event-insert-before'));
    expect(onInsert).toHaveBeenCalledWith(CUES[1].id, 'before');
  });

  it('shows cue text as a single-line preview, not an input', () => {
    render(<EventGrid cues={CUES} />);
    const cell = screen.getAllByTestId('cue-text')[0];

    expect(cell.tagName).toBe('TD');
    expect(cell).toHaveTextContent('첫 줄');
    // 편집은 편집 박스가 맡는다 — 행 안에 입력이 남아 있으면 안 된다.
    expect(cell.querySelector('input')).toBeNull();
  });

  it('folds hard breaks into one line so rows keep their height', () => {
    const wrapped = [{...CUES[0], text: '첫 줄\\N둘째 줄'}];
    render(<EventGrid cues={wrapped} />);
    expect(screen.getByTestId('cue-text')).toHaveTextContent('첫 줄 ↵ 둘째 줄');
  });

  it('draws only a window of rows once the document is long', () => {
    const many: AssCue[] = Array.from({length: 500}, (_, index) => ({
      ...createCue(DOC, {start: index, end: index + 0.5, text: `줄 ${index}`}),
      id: `cue_many_${index}`,
    }));
    render(<EventGrid cues={many} />);

    // 500줄을 전부 그리면 편집기가 멈춘다. 여백 행이 스크롤 길이를 대신한다.
    expect(rows().length).toBeLessThan(200);
    expect(
      screen.getByTestId('event-grid').querySelector('[data-virtualized]')
    ).toBeTruthy();
  });

  it('stays read-only when asked', () => {
    render(<EventGrid cues={CUES} readOnly onAdd={vi.fn()} />);
    expect(screen.getByTestId('cue-add')).toBeDisabled();
  });
});

describe('EventGrid reading speed', () => {
  it('prints a rounded CPS per row', () => {
    // "첫 줄" 은 보이는 글자 3개, 3초짜리 큐라 1 CPS 다.
    render(<EventGrid cues={CUES} />);
    expect(screen.getAllByTestId('cue-cps')[0]).toHaveTextContent('1');
  });

  it('escalates the cell colour past the thresholds', () => {
    const fast = [
      {...CUES[0], start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'},
      {...CUES[1], start: 2, end: 3, text: '열여섯자'},
    ];
    render(<EventGrid cues={fast} />);

    expect(screen.getAllByTestId('cue-cps')[0]).toHaveAttribute(
      'data-cps-level',
      'danger'
    );
    expect(screen.getAllByTestId('cue-cps')[1]).toHaveAttribute('data-cps-level', 'ok');
  });

  it('leaves the cell empty where reading speed means nothing', () => {
    // 주석 줄은 렌더되지 않으니 읽기 속도를 따질 대상이 아니다.
    render(<EventGrid cues={CUES} />);
    expect(screen.getAllByTestId('cue-cps')[2]).toHaveTextContent('');
  });
});

describe('EventGrid bulk edits', () => {
  it('sets one style across the whole selection', async () => {
    const onBulkPatch = vi.fn();
    render(
      <EventGrid
        cues={CUES}
        styles={DOC.styles}
        selectedIds={[CUES[0].id, CUES[1].id]}
        activeId={CUES[0].id}
        onBulkPatch={onBulkPatch}
      />
    );

    fireEvent.contextMenu(rows()[0]);
    await userEvent.click(await screen.findByTestId('event-set-style'));
    await userEvent.click(await screen.findByTestId('event-set-style-Default'));

    expect(onBulkPatch).toHaveBeenCalledWith([CUES[0].id, CUES[1].id], {
      style: 'Default',
    });
  });

  it('hides the style submenu when there are no styles to pick', async () => {
    render(<EventGrid cues={CUES} selectedIds={[CUES[0].id]} activeId={CUES[0].id} />);
    fireEvent.contextMenu(rows()[0]);
    expect(await screen.findByTestId('event-set-style')).toHaveAttribute(
      'data-disabled'
    );
  });

  it('opens the shift dialog from the menu', async () => {
    const onShiftTimes = vi.fn();
    render(<EventGrid cues={CUES} onShiftTimes={onShiftTimes} />);

    fireEvent.contextMenu(rows()[0]);
    await userEvent.click(await screen.findByTestId('event-shift-times'));
    expect(onShiftTimes).toHaveBeenCalled();
  });
});
