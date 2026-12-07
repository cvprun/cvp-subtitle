import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {createCue, parseAssDocument} from '@/lib/document';
import type {AssCue} from '@/lib/document';

import CueList from '@/components/CueList';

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

describe('CueList', () => {
  it('lists every cue with its timing and metadata', () => {
    render(<CueList cues={CUES} />);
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
    render(<CueList cues={[]} />);
    expect(screen.getByTestId('event-grid-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('event-row')).not.toBeInTheDocument();
  });

  it('marks comment rows apart from dialogue', () => {
    render(<CueList cues={CUES} />);
    expect(rows()[2].className).toContain('text-muted-foreground');
  });

  it('highlights the cue under the playhead', () => {
    render(<CueList cues={CUES} currentTime={6} />);
    expect(rows()[1]).toHaveAttribute('data-playing');
    expect(rows()[0]).not.toHaveAttribute('data-playing');
  });

  it('reports plain, toggle and range clicks apart', () => {
    const onSelect = vi.fn();
    render(<CueList cues={CUES} onSelect={onSelect} />);

    fireEvent.pointerDown(rows()[0]);
    expect(onSelect).toHaveBeenLastCalledWith(CUES[0].id, 'replace');

    fireEvent.pointerDown(rows()[1], {ctrlKey: true});
    expect(onSelect).toHaveBeenLastCalledWith(CUES[1].id, 'toggle');

    fireEvent.pointerDown(rows()[2], {shiftKey: true});
    expect(onSelect).toHaveBeenLastCalledWith(CUES[2].id, 'extend');
  });

  it('moves the active row with the arrow keys', () => {
    const onSelect = vi.fn();
    render(
      <CueList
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
      <CueList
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
    const {rerender} = render(<CueList cues={CUES} selectedIds={[CUES[0].id]} />);
    expect(screen.queryByTestId('event-grid-selection-count')).not.toBeInTheDocument();

    rerender(<CueList cues={CUES} selectedIds={[CUES[0].id, CUES[1].id]} />);
    expect(screen.getByTestId('event-grid-selection-count')).toHaveTextContent('2');
  });

  it('acts on the whole selection from the context menu', async () => {
    const onDelete = vi.fn();
    render(
      <CueList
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
    render(<CueList cues={CUES} selectedIds={[CUES[0].id]} onSelect={onSelect} />);

    fireEvent.contextMenu(rows()[2]);
    expect(onSelect).toHaveBeenCalledWith(CUES[2].id, 'replace');
  });

  it('offers the reverse label once every selected row is a comment', async () => {
    render(<CueList cues={CUES} selectedIds={[CUES[2].id]} activeId={CUES[2].id} />);

    fireEvent.contextMenu(rows()[2]);
    expect(await screen.findByTestId('event-toggle-comment')).toHaveTextContent(
      'Make dialogue'
    );
  });

  it('inserts around the active row', async () => {
    const onInsert = vi.fn();
    render(
      <CueList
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

  it('shows the text without its override tags or hard breaks', () => {
    const tagged = [{...CUES[0], text: '{\\b1}첫 줄{\\b0}\\N둘째 줄'}];
    render(<CueList cues={tagged} />);
    const text = screen.getByTestId('cue-text');
    expect(text.textContent).toBe('첫 줄\n둘째 줄');
    expect(text.querySelector('input, textarea')).toBeNull();
  });

  it('opens the active row for editing', () => {
    render(<CueList cues={CUES} selectedIds={[CUES[1].id]} activeId={CUES[1].id} />);
    expect(screen.getByTestId('cue-text-editor')).toHaveValue('둘째 줄');
    // 펼친 줄 밖의 줄은 미리보기 글자다.
    expect(screen.getAllByTestId('cue-text')).toHaveLength(2);
  });

  it('keeps every row folded while several rows are selected', () => {
    render(
      <CueList
        cues={CUES}
        selectedIds={[CUES[0].id, CUES[1].id]}
        activeId={CUES[1].id}
      />
    );
    expect(screen.queryByTestId('cue-text-editor')).toBeNull();
  });

  it('does not reselect when the open row is clicked inside its editor', () => {
    const onSelect = vi.fn();
    render(
      <CueList
        cues={CUES}
        selectedIds={[CUES[0].id]}
        activeId={CUES[0].id}
        onSelect={onSelect}
      />
    );
    fireEvent.pointerDown(screen.getByTestId('cue-text-editor'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('deletes the selection with the Delete key outside the text', () => {
    const onDelete = vi.fn();
    render(
      <CueList
        cues={CUES}
        selectedIds={[CUES[0].id, CUES[1].id]}
        activeId={CUES[1].id}
        onDelete={onDelete}
      />
    );
    fireEvent.keyDown(screen.getByRole('list'), {key: 'Delete'});
    expect(onDelete).toHaveBeenCalledWith([CUES[0].id, CUES[1].id]);
  });

  it('runs row actions from the open row menu', async () => {
    const onInsert = vi.fn();
    const onSetKind = vi.fn();
    render(
      <CueList
        cues={CUES}
        selectedIds={[CUES[0].id]}
        activeId={CUES[0].id}
        onInsert={onInsert}
        onSetKind={onSetKind}
      />
    );
    await userEvent.click(screen.getByTestId('cue-row-menu'));
    await userEvent.click(await screen.findByTestId('cue-row-insert-after'));
    expect(onInsert).toHaveBeenCalledWith(CUES[0].id, 'after');

    await userEvent.click(screen.getByTestId('cue-row-menu'));
    await userEvent.click(await screen.findByTestId('cue-row-comment'));
    expect(onSetKind).toHaveBeenCalledWith([CUES[0].id], 'comment');
  });

  it('filters down to the rows that read too fast', async () => {
    const fast = [
      {...CUES[0], start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'},
      CUES[1],
    ];
    render(<CueList cues={fast} />);
    await userEvent.click(screen.getByTestId('cue-list-fast-only'));
    expect(rows()).toHaveLength(1);
    // 번호는 걸러도 원래 자리를 지킨다.
    expect(rows()[0]).toHaveTextContent('1');

    render(<CueList cues={[CUES[1]]} />);
    await userEvent.click(screen.getAllByTestId('cue-list-fast-only')[1]);
    expect(screen.getByTestId('event-grid-empty')).toHaveTextContent('No row');
  });

  it('chips a style other than the default one', () => {
    const styled = [{...CUES[0], style: 'Sign'}, CUES[1]];
    render(<CueList cues={styled} styles={DOC.styles} />);
    expect(screen.getAllByTestId('cue-row-style')).toHaveLength(1);
    expect(screen.getByTestId('cue-row-style')).toHaveTextContent('Sign');
  });

  it('draws only a window of rows once the document is long', () => {
    const many: AssCue[] = Array.from({length: 500}, (_, index) => ({
      ...createCue(DOC, {start: index, end: index + 0.5, text: `줄 ${index}`}),
      id: `cue_many_${index}`,
    }));
    render(<CueList cues={many} />);

    // 500줄을 전부 그리면 편집기가 멈춘다. 여백 행이 스크롤 길이를 대신한다.
    expect(rows().length).toBeLessThan(200);
    expect(
      screen.getByTestId('event-grid').querySelector('[data-virtualized]')
    ).toBeTruthy();
  });

  it('stays read-only when asked', () => {
    render(<CueList cues={CUES} readOnly onAdd={vi.fn()} />);
    expect(screen.getByTestId('cue-add')).toBeDisabled();
  });
});

describe('CueList reading speed', () => {
  it('prints a rounded CPS per row', () => {
    // "첫 줄" 은 보이는 글자 3개, 3초짜리 큐라 1 CPS 다.
    render(<CueList cues={CUES} />);
    expect(screen.getAllByTestId('cue-cps')[0]).toHaveTextContent('1');
  });

  it('escalates the cell colour past the thresholds', () => {
    const fast = [
      {...CUES[0], start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'},
      {...CUES[1], start: 2, end: 3, text: '열여섯자'},
    ];
    render(<CueList cues={fast} />);

    expect(screen.getAllByTestId('cue-cps')[0]).toHaveAttribute(
      'data-cps-level',
      'danger'
    );
    expect(screen.getAllByTestId('cue-cps')[1]).toHaveAttribute('data-cps-level', 'ok');
  });

  it('leaves the badge out where reading speed means nothing', () => {
    // 주석 줄은 렌더되지 않으니 읽기 속도를 따질 대상이 아니다.
    render(<CueList cues={CUES} />);
    expect(screen.getAllByTestId('cue-cps')).toHaveLength(2);
    expect(rows()[2].querySelector('[data-testid="cue-cps"]')).toBeNull();
  });
});

describe('CueList bulk edits', () => {
  it('sets one style across the whole selection', async () => {
    const onBulkPatch = vi.fn();
    render(
      <CueList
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
    render(<CueList cues={CUES} selectedIds={[CUES[0].id]} activeId={CUES[0].id} />);
    fireEvent.contextMenu(rows()[0]);
    expect(await screen.findByTestId('event-set-style')).toHaveAttribute(
      'data-disabled'
    );
  });

  it('opens the shift dialog from the menu', async () => {
    const onShiftTimes = vi.fn();
    render(<CueList cues={CUES} onShiftTimes={onShiftTimes} />);

    fireEvent.contextMenu(rows()[0]);
    await userEvent.click(await screen.findByTestId('event-shift-times'));
    expect(onShiftTimes).toHaveBeenCalled();
  });
});

describe('CueList text editing', () => {
  const CUE = {...CUES[0]};
  function open(props: Partial<Parameters<typeof CueList>[0]> = {}) {
    render(
      <CueList cues={[CUE]} selectedIds={[CUE.id]} activeId={CUE.id} {...props} />
    );
    return screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
  }

  it('wraps the selected text in a toggle tag', async () => {
    const onChange = vi.fn();
    const textarea = open({onChange});
    textarea.setSelectionRange(0, 2);
    await userEvent.click(screen.getByTestId('cue-tag-b'));
    expect(onChange).toHaveBeenCalledWith({text: '{\\b1}첫 {\\b0}줄'});
  });

  it('inserts a toggle tag at the cursor with nothing selected', async () => {
    const onChange = vi.fn();
    const textarea = open({onChange});
    textarea.setSelectionRange(0, 0);
    await userEvent.click(screen.getByTestId('cue-tag-i'));
    expect(onChange).toHaveBeenCalledWith({text: '{\\i1}첫 줄'});
  });

  it('inserts a colour tag in ASS byte order', () => {
    const onChange = vi.fn();
    open({onChange}).setSelectionRange(0, 0);
    // 빨강은 ASS 에서 &H0000FF& 다 — 바이트가 BGR 순서다.
    fireEvent.change(screen.getByTestId('cue-tag-color-1'), {
      target: {value: '#ff0000'},
    });
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\c&H0000FF&}첫 줄'});
  });

  it('keeps the rarer tags behind the more button', async () => {
    const onChange = vi.fn();
    open({onChange}).setSelectionRange(0, 0);
    expect(screen.queryByTestId('cue-tag-size')).toBeNull();

    await userEvent.click(screen.getByTestId('cue-tag-more'));
    fireEvent.change(await screen.findByTestId('cue-tag-color-3'), {
      target: {value: '#00ff00'},
    });
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\3c&H00FF00&}첫 줄'});
  });

  it('inserts a font size tag on enter', async () => {
    const onChange = vi.fn();
    open({onChange}).setSelectionRange(0, 0);
    await userEvent.click(screen.getByTestId('cue-tag-more'));
    await userEvent.type(await screen.findByTestId('cue-tag-size'), '72{Enter}');
    expect(onChange).toHaveBeenLastCalledWith({text: '{\\fs72}첫 줄'});
  });

  it('inserts a hard break on shift plus enter', async () => {
    const onChange = vi.fn();
    const textarea = open({onChange});
    textarea.focus();
    textarea.setSelectionRange(2, 2);
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onChange).toHaveBeenCalledWith({text: '첫 \\N줄'});
  });

  it('moves on rather than typing a newline on plain enter', async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    open({onChange, onCommit}).focus();
    await userEvent.keyboard('{Enter}');
    expect(onCommit).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves the text with Escape', async () => {
    open().focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('list')).toHaveFocus();
  });

  it('locks the text and the toolbar when read-only', () => {
    open({readOnly: true});
    expect(screen.getByTestId('cue-text-editor')).toBeDisabled();
    expect(screen.getByTestId('cue-tag-b')).toBeDisabled();
  });

  it('counts only the characters that reach the screen', () => {
    render(
      <CueList
        cues={[{...CUE, text: '{\\b1}첫 줄{\\b0}'}]}
        selectedIds={[CUE.id]}
        activeId={CUE.id}
      />
    );
    expect(screen.getByTestId('cue-char-count')).toHaveTextContent('3');
  });

  it('flags a cue nobody can read in time', () => {
    render(
      <CueList
        cues={[{...CUE, start: 0, end: 0.5, text: '열여섯 글자짜리 대사입니다'}]}
        selectedIds={[CUE.id]}
        activeId={CUE.id}
      />
    );
    expect(screen.getByTestId('cue-cps-badge')).toHaveAttribute(
      'data-cps-level',
      'danger'
    );
  });
});

describe('CueList search highlight', () => {
  it('marks the matched rows and the matched words', () => {
    render(
      <CueList cues={CUES} matchIds={new Set([CUES[0].id])} highlight={{query: '줄'}} />
    );
    const [first, second] = screen.getAllByTestId('event-row');
    expect(first).toHaveAttribute('data-match', 'true');
    expect(second).not.toHaveAttribute('data-match');
    expect(screen.getAllByTestId('cue-text-match')[0]).toHaveTextContent('줄');
  });

  it('marks nothing in the text when searching another field', () => {
    render(<CueList cues={CUES} highlight={{query: '줄', field: 'name'}} />);
    expect(screen.queryByTestId('cue-text-match')).not.toBeInTheDocument();
  });
});
