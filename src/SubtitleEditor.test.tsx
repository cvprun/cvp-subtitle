import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';

import {fromSidecar, toSidecar} from '@/lib/bake';
import type {ShapeTrack} from '@/lib/shapes';
import {cueTextValue, selectCueText, typeCueText} from '@/test/cue-text';
import SubtitleEditor, {
  type SubtitleEditorProps,
  type SubtitleEditorSavePayload,
} from '@/SubtitleEditor';

// videos 의 페이지 시험(`[subtitleId].test.tsx`)에서 편집 동작을 보는 건을 옮겼다. 서버 · 역할 · 주소를 보는 건은
// 옮기지 않았다(docs/guides/origin.md "옮기며 바꾼 것").

// CodeMirror 는 contenteditable 이라 jsdom 에서 다루기 어려워 textarea 로 대체한다.
vi.mock('@uiw/react-codemirror', () => ({
  default: ({value}: {value: string}) => (
    <textarea data-testid="raw-source" defaultValue={value} />
  ),
}));

// 실제 미리보기는 jassub(워커 · wasm)를 끌어온다. 편집기 시험의 관심사가 아니다. 미리보기 글자를 속성으로 드러낸다.
// 영상 길이는 12초로 알린다(타임라인의 폭).
vi.mock('@/components/PreviewPlayer', () => ({
  default: ({
    assText,
    controls,
    onVideoElement,
  }: {
    assText?: string;
    controls?: string;
    onVideoElement?: (element: HTMLVideoElement | null) => void;
  }) => (
    <div data-testid="preview-player" data-track={assText} data-controls={controls}>
      <video
        data-testid="preview-video"
        ref={el => {
          if (el) Object.defineProperty(el, 'duration', {value: 12});
          onVideoElement?.(el);
        }}
      />
    </div>
  ),
}));

const SOURCE = `[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0000,0000,0000,,첫 줄
`;

/**
 * 그리드의 한 줄을 마우스로 누른다. `pointerType` 을 비워 두면 Radix ContextMenu 가
 * 터치로 보고 700ms 길게 누르기 타이머를 건다 — 테스트가 그보다 오래 걸리면 메뉴가
 * 열려 `body` 에 `pointer-events: none` 이 걸리고 뒤따르는 클릭이 전부 막힌다.
 */
function pressRow(rowIndex = 0, init: PointerEventInit = {}) {
  fireEvent.pointerDown(screen.getAllByTestId('event-row')[rowIndex], {
    pointerType: 'mouse',
    ...init,
  });
}

/** 목록에서 한 줄을 고르고 펼친 줄의 글 상자에 글자를 넣는다. */
async function typeIntoCue(text: string, rowIndex = 0) {
  pressRow(rowIndex);
  await typeCueText(await screen.findByTestId('cue-text-editor'), text);
}

/** 한 행의 시작·끝. 목록은 시간을 입력이 아니라 글자로 보여 준다. */
function cueTimes(rowIndex = 0) {
  const row = screen.getAllByTestId('event-row')[rowIndex];
  return [
    row.querySelector('[data-testid="cue-row-start"]')?.textContent,
    row.querySelector('[data-testid="cue-row-end"]')?.textContent,
  ];
}

/** 처음 자막 · 도형 · 저장. 각 시험이 렌더하기 전에 고친다. */
const fixture: {ass: string; shapes: ShapeTrack[] | undefined} = {
  ass: SOURCE,
  shapes: undefined,
};
const onSave = vi.fn<(payload: SubtitleEditorSavePayload) => Promise<void>>();
const onDirtyChange = vi.fn<(dirty: boolean) => void>();

function editorProps(props: Partial<SubtitleEditorProps> = {}): SubtitleEditorProps {
  return {
    documentKey: 's1',
    video: {src: 'blob:clip'},
    initialAss: fixture.ass,
    initialShapes: fixture.shapes,
    onSave,
    onDirtyChange,
    ...props,
  };
}

function renderEditor(props: Partial<SubtitleEditorProps> = {}) {
  return render(<SubtitleEditor {...editorProps(props)} />);
}

// 문구 단언은 영어 번역을 본다 — 기본 언어는 ko 다.
beforeAll(async () => {
  await i18n.changeLanguage('en');
});
afterAll(async () => {
  await i18n.changeLanguage('ko');
});

beforeEach(() => {
  fixture.ass = SOURCE;
  // 도형이 없는 자막이 기본값이다.
  fixture.shapes = undefined;
  onSave.mockReset().mockResolvedValue(undefined);
  onDirtyChange.mockReset();
});

describe('SubtitleEditor', () => {
  it('opens read-only without a save button', async () => {
    renderEditor({readOnly: true});
    await screen.findAllByTestId('event-row');
    expect(screen.queryByTestId('subtitle-save')).toBeNull();
    expect(screen.getByTestId('subtitle-status')).toHaveTextContent('Read-only');
  });

  it('loads the track and lists its cues', async () => {
    renderEditor();
    expect(await screen.findByTestId('event-grid')).toBeInTheDocument();
    expect(screen.getAllByTestId('event-row')).toHaveLength(1);
    expect(screen.getByTestId('cue-text')).toHaveTextContent('첫 줄');
  });

  it('fills the main area instead of a width-capped page container', async () => {
    renderEditor();
    const shell = await screen.findByTestId('subtitle-editor-shell');
    // host 가 준 자리를 채운다 — 폭 제한이 없고, 높이는 뷰포트 식이 아니라 host 의 틀이 정한다.
    expect(shell).toHaveClass('min-h-0', 'flex-1');
    expect(shell.className).not.toMatch(/100vh|100dvh|h-screen/);
    expect(shell.className).not.toContain('max-w-');
  });

  it('lays the list, preview, inspector and timeline out as separate regions', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('subtitle-editor-list')).toContainElement(
      screen.getByTestId('event-grid')
    );
    expect(screen.getByTestId('subtitle-editor-stage')).toContainElement(
      screen.getByTestId('video-stage')
    );
    expect(screen.getByTestId('subtitle-editor-inspector')).toContainElement(
      screen.getByTestId('inspector')
    );
    // 타임라인은 세 영역 밖, 아래쪽 전체 폭 줄이 소유한다.
    expect(screen.getByTestId('subtitle-editor-timeline')).toContainElement(
      screen.getByTestId('subtitle-timeline')
    );
  });

  it('moves the playhead to a row when it is picked', async () => {
    fixture.ass = `${SOURCE}Dialogue: 0,0:00:05.00,0:00:06.00,Default,,0000,0000,0000,,둘째 줄\n`;
    renderEditor();
    await screen.findAllByTestId('event-row');
    pressRow(1);
    const video = screen.getByTestId('preview-player').querySelector('video')!;
    expect(video.currentTime).toBe(5);

    // 여러 줄을 고를 때는 옮기지 않는다.
    pressRow(0, {ctrlKey: true});
    expect(video.currentTime).toBe(5);
  });

  it('keeps save disabled until something changes', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('subtitle-save')).toBeDisabled();

    await typeIntoCue('!');
    await waitFor(() => expect(screen.getByTestId('subtitle-save')).toBeEnabled());
  });

  it('writes the serialized document back and goes clean', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await typeIntoCue('!');
    await userEvent.click(await screen.findByTestId('subtitle-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [{ass: text, shapes}] = onSave.mock.calls[0];
    expect(shapes).toEqual([]);
    expect(text).toContain('첫 줄!');
    expect(text).toContain('[Events]');

    await waitFor(() => expect(screen.getByTestId('subtitle-save')).toBeDisabled());
  });

  it('keeps tags and their places when only the words are edited', async () => {
    fixture.ass = SOURCE.replace('첫 줄', '{\\b1}굵게{\\b0}, {\\pos(24,300)}글');
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    const editor = await screen.findByTestId('cue-text-editor');
    // 태그는 칩으로 접혀 보인다.
    expect(within(editor).getAllByTestId('cue-text-chip')).toHaveLength(3);
    await typeCueText(editor, '자');
    await userEvent.click(screen.getByTestId('subtitle-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].ass).toContain(
      ',{\\b1}굵게{\\b0}, {\\pos(24,300)}글자'
    );
  });

  it('surfaces a save failure and stays dirty', async () => {
    onSave.mockRejectedValue(new Error('Insufficient permissions'));
    renderEditor();
    await screen.findByTestId('event-grid');

    await typeIntoCue('!');
    await userEvent.click(await screen.findByTestId('subtitle-save'));

    expect(await screen.findByTestId('subtitle-editor-error')).toHaveTextContent(
      'Insufficient permissions'
    );
    expect(screen.getByTestId('subtitle-save')).toBeEnabled();
  });

  it('undoes an edit', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await typeIntoCue('!');
    await waitFor(() => expect(cueTextValue()).toBe('첫 줄!'));

    await userEvent.click(screen.getByTestId('subtitle-undo'));
    await waitFor(() => expect(cueTextValue()).toBe('첫 줄'));
  });

  it('feeds the edited document to the preview player', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('첫 줄')
      )
    );
  });

  it('adds a cue from the toolbar', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('cue-add'));
    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
  });

  it('shows the same cues on the timeline', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('subtitle-timeline')).toBeInTheDocument();
    expect(screen.getAllByTestId('timeline-cue')).toHaveLength(1);
  });

  it('shares the selection between the timeline and the cue list', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.pointerDown(screen.getByTestId('timeline-cue'), {
      clientX: 40,
      pointerId: 1,
    });
    await waitFor(() =>
      expect(screen.getByTestId('event-row')).toHaveAttribute('data-selected')
    );
  });

  it('records a timeline drag as a single undo step', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    const block = screen.getByTestId('timeline-cue');

    fireEvent.pointerDown(block, {clientX: 40, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 60, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 80, pointerId: 1});
    fireEvent.pointerUp(block, {clientX: 80, pointerId: 1});

    await waitFor(() => expect(cueTimes()).toEqual(['0:00:03.00', '0:00:05.00']));

    // One undo puts the cue back where it started - the intermediate drag
    // positions never reached the store.
    await userEvent.click(screen.getByTestId('subtitle-undo'));
    await waitFor(() => expect(cueTimes()).toEqual(['0:00:01.00', '0:00:03.00']));
  });
});

describe('SubtitleEditor selection', () => {
  const MULTI =
    SOURCE + 'Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,둘째 줄\n';

  it('selects a range with shift and reports the count', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    pressRow(1, {shiftKey: true});

    await waitFor(() =>
      expect(screen.getByTestId('event-grid-selection-count')).toHaveTextContent('2')
    );
  });

  it('deletes every selected row in one undo step', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    pressRow(1, {shiftKey: true});
    fireEvent.contextMenu(screen.getAllByTestId('event-row')[1]);
    await userEvent.click(await screen.findByTestId('event-delete'));

    await waitFor(() =>
      expect(screen.getByTestId('event-grid-empty')).toBeInTheDocument()
    );

    // 두 줄이 한 스텝으로 사라졌으니 한 번 되돌리면 둘 다 돌아온다.
    await userEvent.click(screen.getByTestId('subtitle-undo'));
    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
  });

  it('turns a row into a comment from the context menu', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    fireEvent.contextMenu(screen.getByTestId('event-row'));
    await userEvent.click(await screen.findByTestId('event-toggle-comment'));

    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('Comment: ')
      )
    );
  });

  it('inserts a cue before the active row', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    fireEvent.contextMenu(screen.getByTestId('event-row'));
    await userEvent.click(await screen.findByTestId('event-insert-before'));

    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
    // 앞에 끼운 줄은 원래 줄이 시작하는 곳에서 끝난다.
    expect(cueTimes(0)[1]).toBe('0:00:01.00');
  });
});

describe('SubtitleEditor inspector', () => {
  const MULTI =
    SOURCE + 'Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,둘째 줄\n';

  it('waits for a selection before offering fields', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('inspector-empty')).toBeInTheDocument();

    pressRow();
    expect(cueTextValue(await screen.findByTestId('cue-text-editor'))).toBe('첫 줄');
    expect(screen.getByTestId('cue-start')).toHaveValue('0:00:01.00');
  });

  it('turns the inspector into a bulk editor for several rows', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow(0);
    pressRow(1, {shiftKey: true});
    expect(await screen.findByTestId('multi-inspector')).toBeInTheDocument();
    expect(screen.getByTestId('cue-list-bulk-bar')).toHaveTextContent('2');

    await userEvent.type(screen.getByTestId('multi-shift-seconds'), '1');
    await userEvent.click(screen.getByTestId('multi-shift-apply'));
    await waitFor(() => expect(cueTimes(1)).toEqual(['0:00:06.00', '0:00:08.00']));
    expect(cueTimes(0)).toEqual(['0:00:02.00', '0:00:04.00']);

    // 선택을 풀면 일괄 편집도 닫힌다.
    await userEvent.click(screen.getByTestId('cue-list-clear-selection'));
    expect(screen.getByTestId('inspector-empty')).toBeInTheDocument();
  });

  it('follows the grid selection', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow(1);
    await waitFor(() => expect(cueTextValue()).toBe('둘째 줄'));
  });

  it('writes an edit straight into the preview document', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await typeIntoCue('!');
    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('첫 줄!')
      )
    );
    // 펼친 줄의 글 상자도 같은 글자를 보여 준다.
    expect(cueTextValue()).toBe('첫 줄!');
  });

  it('moves to the next row on enter', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    const textarea = await screen.findByTestId('cue-text-editor');
    textarea.focus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(cueTextValue()).toBe('둘째 줄'));
  });

  it('adds a row when enter runs off the end', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    const textarea = await screen.findByTestId('cue-text-editor');
    textarea.focus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
    // 새 줄은 마지막 줄이 끝난 자리에서 시작한다.
    expect(cueTimes(1)[0]).toBe('0:00:03.00');
  });

  it('applies a tag from the toolbar to the selected text', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    selectCueText(0, 2, await screen.findByTestId('cue-text-editor'));
    await userEvent.click(screen.getByTestId('cue-tag-b'));

    await waitFor(() => expect(cueTextValue()).toBe('{\\b1}첫 {\\b0}줄'));
  });
});

describe('SubtitleEditor shift times', () => {
  const MULTI =
    SOURCE + 'Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,둘째 줄\n';

  it('opens from the keyboard and moves every row', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'i', ctrlKey: true});
    await userEvent.click(await screen.findByTestId('shift-apply'));

    await waitFor(() => expect(cueTimes(0)).toEqual(['0:00:02.00', '0:00:04.00']));
    expect(cueTimes(1)).toEqual(['0:00:06.00', '0:00:08.00']);
  });

  it('moves only the selected rows when asked', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow(1);
    fireEvent.keyDown(window, {key: 'i', ctrlKey: true});
    await userEvent.click(await screen.findByTestId('shift-scope-selected'));
    await userEvent.click(screen.getByTestId('shift-apply'));

    await waitFor(() => expect(cueTimes(1)).toEqual(['0:00:06.00', '0:00:08.00']));
    // 고르지 않은 줄은 그대로다.
    expect(cueTimes(0)).toEqual(['0:00:01.00', '0:00:03.00']);
  });

  it('undoes a whole shift in one step', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'i', ctrlKey: true});
    await userEvent.click(await screen.findByTestId('shift-apply'));
    await waitFor(() => expect(cueTimes(0)[0]).toBe('0:00:02.00'));

    await userEvent.click(screen.getByTestId('subtitle-undo'));
    await waitFor(() => expect(cueTimes(0)[0]).toBe('0:00:01.00'));
    expect(cueTimes(1)[0]).toBe('0:00:05.00');
  });

  it('applies a bulk style change to the selection', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    pressRow(1, {shiftKey: true});
    fireEvent.contextMenu(screen.getAllByTestId('event-row')[1]);
    await userEvent.click(await screen.findByTestId('event-set-layer'));
    await userEvent.click(await screen.findByTestId('event-set-layer-2'));

    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('Dialogue: 2,')
      )
    );
  });
});

describe('SubtitleEditor search', () => {
  const MULTI =
    SOURCE +
    'Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,첫 줄이 또 나온다\n' +
    'Dialogue: 0,0:00:09.00,0:00:11.00,Default,,0000,0000,0000,,다른 줄\n';

  it('counts matches as the query is typed', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'f', ctrlKey: true});
    await userEvent.type(await screen.findByTestId('search-query'), '첫 줄');

    await waitFor(() =>
      expect(screen.getByTestId('search-status')).toHaveTextContent('2')
    );
  });

  it('walks the selection through the matches and wraps around', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'f', ctrlKey: true});
    await userEvent.type(await screen.findByTestId('search-query'), '첫 줄');

    await userEvent.click(screen.getByTestId('search-next'));
    await waitFor(() =>
      expect(screen.getAllByTestId('event-row')[0]).toHaveAttribute('data-selected')
    );

    await userEvent.click(screen.getByTestId('search-next'));
    await waitFor(() =>
      expect(screen.getAllByTestId('event-row')[1]).toHaveAttribute('data-selected')
    );

    // 끝에서 한 번 더 누르면 처음으로 돌아간다 — 뒤쪽에서 멈추면 앞의 매치를 못 찾는다.
    await userEvent.click(screen.getByTestId('search-next'));
    await waitFor(() =>
      expect(screen.getAllByTestId('event-row')[0]).toHaveAttribute('data-selected')
    );
  });

  it('selects every match at once', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'f', ctrlKey: true});
    await userEvent.type(await screen.findByTestId('search-query'), '첫 줄');
    await userEvent.click(screen.getByTestId('search-select-all'));

    await waitFor(() =>
      expect(screen.getByTestId('event-grid-selection-count')).toHaveTextContent('2')
    );
  });

  it('replaces everywhere in one undo step', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'h', ctrlKey: true});
    await userEvent.type(await screen.findByTestId('search-query'), '줄');
    await userEvent.type(screen.getByTestId('search-replacement'), '행');
    await userEvent.click(screen.getByTestId('search-replace-all'));

    await waitFor(() =>
      expect(screen.getAllByTestId('cue-text')[0]).toHaveTextContent('첫 행')
    );
    expect(screen.getAllByTestId('cue-text')[2]).toHaveTextContent('다른 행');

    // 막대는 모달이 아니라서 닫지 않아도 뒤쪽 단추를 누를 수 있다.
    // 세 줄이 한 스텝으로 바뀌었으니 한 번 되돌리면 전부 돌아온다.
    await userEvent.click(screen.getByTestId('subtitle-undo'));
    await waitFor(() =>
      expect(screen.getAllByTestId('cue-text')[0]).toHaveTextContent('첫 줄')
    );
    expect(screen.getAllByTestId('cue-text')[2]).toHaveTextContent('다른 줄');
  });

  it('keeps the list and preview in view while it marks the matches', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'f', ctrlKey: true});
    const bar = await screen.findByTestId('find-bar');
    expect(screen.getByTestId('subtitle-editor-list')).toContainElement(bar);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-replacement')).not.toBeInTheDocument();

    await userEvent.type(screen.getByTestId('search-query'), '첫 줄');
    await waitFor(() =>
      expect(
        screen.getAllByTestId('event-row').filter(row => row.dataset.match)
      ).toHaveLength(2)
    );
    expect(screen.getAllByTestId('cue-text-match').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByTestId('search-next'));
    await waitFor(() =>
      expect(screen.getByTestId('search-status')).toHaveTextContent('1/2')
    );

    // Esc 로 닫으면 칠한 것도 사라진다.
    await userEvent.type(screen.getByTestId('search-query'), '{Escape}');
    expect(screen.queryByTestId('find-bar')).not.toBeInTheDocument();
    expect(
      screen.getAllByTestId('event-row').filter(row => row.dataset.match)
    ).toHaveLength(0);
  });

  it('opens the replace row with Ctrl+H and from the header box', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('subtitle-find'));
    expect(await screen.findByTestId('find-bar')).toHaveAttribute('data-mode', 'find');
    fireEvent.keyDown(window, {key: 'h', ctrlKey: true});
    expect(screen.getByTestId('find-bar')).toHaveAttribute('data-mode', 'replace');
    expect(screen.getByTestId('search-replacement')).toBeInTheDocument();
  });

  it('surfaces a broken pattern rather than searching with it', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'f', ctrlKey: true});
    await userEvent.click(await screen.findByTestId('search-use-regex'));
    await userEvent.type(screen.getByTestId('search-query'), '(');

    await waitFor(() => expect(screen.getByTestId('search-next')).toBeDisabled());
  });
});

describe('SubtitleEditor preview stage', () => {
  it('puts the draw menu and add-cue under the video', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    const bar = screen.getByTestId('subtitle-editor-stage-bar');
    const menu = screen.getByTestId('shape-draw-menu');
    // 도구는 무대 바깥(아래 줄)에 있어야 미리보기를 가리지도 밀지도 않는다.
    expect(screen.getByTestId('video-stage')).not.toContainElement(menu);
    expect(bar).toContainElement(menu);
    expect(bar).toContainElement(screen.getByTestId('stage-add-cue'));
  });

  it('adds a cue at the playhead from under the video', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    const video = screen.getByTestId('preview-player').querySelector('video');
    if (!video) throw new Error('no video');
    video.currentTime = 5;
    fireEvent(video, new Event('seeked'));
    await userEvent.click(screen.getByTestId('stage-add-cue'));

    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
    expect(cueTimes(1)).toEqual(['0:00:05.00', '0:00:07.00']);
  });

  it('keeps the preview box the same size when a tool is armed', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    const before = screen.getByTestId('video-stage-box').getAttribute('style');
    await userEvent.click(screen.getByTestId('shape-draw-menu'));
    await userEvent.click(await screen.findByTestId('shape-tool-rectangle'));
    expect(screen.getByTestId('shape-draw-menu')).toHaveAttribute(
      'data-tool',
      'rectangle'
    );

    // 힌트가 떠도 상자는 그대로다 — 예전에는 이 줄이 미리보기를 밀어냈다.
    expect(await screen.findByTestId('shape-hint')).toBeInTheDocument();
    expect(screen.getByTestId('video-stage-box').getAttribute('style')).toBe(before);
  });

  it('puts the player and the shape canvas in the same box', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    const box = screen.getByTestId('video-stage-box');
    expect(box).toContainElement(screen.getByTestId('preview-player'));
    expect(box).toContainElement(screen.getByTestId('shape-canvas'));
  });

  it('takes the document ratio until the video reports its own', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    // 이 트랙에는 PlayRes 가 없어 ASS 관례상 384x288(4:3)로 읽힌다.
    expect(
      parseFloat(screen.getByTestId('video-stage-box').style.aspectRatio)
    ).toBeCloseTo(384 / 288);
  });
});

describe('SubtitleEditor with an empty track', () => {
  const EMPTY = `[Script Info]
Title: New subtitle
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  it('opens a track that has no cues at all', async () => {
    fixture.ass = EMPTY;
    renderEditor();

    // 빈 자막(`createEmptyAssText`)으로 새로 쓰는 경로다. 빈 상태에서도 편집기가 선다.
    expect(await screen.findByTestId('event-grid-empty')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-empty')).toBeInTheDocument();
    expect(screen.getByTestId('subtitle-save')).toBeDisabled();
  });

  it('writes the first cue from the empty state', async () => {
    fixture.ass = EMPTY;
    renderEditor();
    await screen.findByTestId('event-grid-empty');

    await userEvent.click(screen.getByTestId('cue-add'));
    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(1));

    await typeCueText(screen.getByTestId('cue-text-editor'), '첫 자막');
    await userEvent.click(await screen.findByTestId('subtitle-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].ass).toContain('첫 자막');
  });

  it('keeps the styles the empty document was created with', async () => {
    fixture.ass = EMPTY;
    renderEditor();
    await screen.findByTestId('event-grid-empty');

    await userEvent.click(screen.getByTestId('inspector-tab-styles'));
    expect(await screen.findByTestId('style-name')).toHaveValue('Default');
  });
});

describe('SubtitleEditor styles and source', () => {
  it('keeps the source editor out of the way until asked', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.queryByTestId('raw-dialog')).not.toBeInTheDocument();
    // 스타일은 대화상자가 아니라 속성 패널의 탭이다.
    expect(screen.queryByTestId('styles-dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('open-styles')).not.toBeInTheDocument();
  });

  it('opens the styles in the inspector tab', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('inspector-tab-styles'));
    expect(await screen.findByTestId('styles-panel')).toBeInTheDocument();
    expect(screen.getByTestId('style-name')).toHaveValue('Default');
    // 미리보기는 가려지지 않는다.
    expect(screen.getByTestId('preview-player')).toBeVisible();
  });

  it('jumps from a cue to the style it uses', async () => {
    fixture.ass = SOURCE.replace(
      'Style: Default,',
      'Style: Sign,Arial,30,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,8,20,20,40,1\nStyle: Default,'
    ).replace(',Default,,0000', ',Sign,,0000');
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    await userEvent.click(await screen.findByTestId('cue-edit-style'));
    expect(await screen.findByTestId('style-name')).toHaveValue('Sign');
  });

  it('opens the source editor from the tools menu', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    // 원문 편집은 머리 막대의 단추 대신 도구 메뉴에 있다.
    expect(screen.queryByTestId('open-raw')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('subtitle-tools'));
    await userEvent.click(await screen.findByTestId('tools-raw'));
    expect(await screen.findByTestId('raw-dialog')).toBeInTheDocument();
  });

  it('feeds a style change straight into the preview', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('inspector-tab-styles'));
    const font = await screen.findByTestId('style-font');
    await userEvent.clear(font);
    await userEvent.type(font, 'Noto Sans');

    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('Noto Sans')
      )
    );
  });
});

describe('SubtitleEditor shortcuts', () => {
  it('lists the shortcuts from the tools menu', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('subtitle-tools'));
    await userEvent.click(await screen.findByTestId('tools-shortcuts'));
    const dialog = await screen.findByTestId('shortcuts-dialog');
    expect(within(dialog).getByText('Ctrl+S')).toBeInTheDocument();
    expect(within(dialog).getByText('[')).toBeInTheDocument();
    expect(within(dialog).getByText('Space / K')).toBeInTheDocument();
  });

  it('opens the shortcuts with ? unless typing', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    fireEvent.keyDown(await screen.findByTestId('cue-text-editor'), {key: '?'});
    expect(screen.queryByTestId('shortcuts-dialog')).not.toBeInTheDocument();

    fireEvent.keyDown(window, {key: '?', shiftKey: true});
    expect(await screen.findByTestId('shortcuts-dialog')).toBeInTheDocument();
  });

  it('stamps the playhead into the selected cue with [ and ]', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    // 큐를 고른 다음 목록 밖으로 포커스를 옮겨야 단축키가 잡힌다.
    // 줄을 고르면 재생 위치가 그 줄의 시작(1초)으로 간다. 끝을 거기에 찍는다.
    pressRow();
    fireEvent.keyDown(document.body, {key: ']'});

    await waitFor(() => expect(cueTimes()).toEqual(['0:00:01.00', '0:00:01.00']));
  });

  it('ignores the stamp keys while typing in a field', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    fireEvent.keyDown(screen.getByTestId('cue-text-editor'), {key: ']'});

    expect(cueTimes()[1]).toBe('0:00:03.00');
  });
});

describe('SubtitleEditor shapes', () => {
  const SIDECAR = {
    version: 1,
    tracks: [
      {
        id: 'shape_1_rectangle',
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
              {x: 0, y: 0},
              {x: 100, y: 100},
            ],
          },
          {
            time: 2,
            points: [
              {x: 200, y: 0},
              {x: 300, y: 100},
            ],
          },
        ],
      },
    ],
  };

  it('starts with no shapes when the sidecar is absent', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('shape-empty')).toBeInTheDocument();
  });

  it('loads shape tracks from the sidecar', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(await screen.findByTestId('shape-track')).toHaveTextContent('highlight');
  });

  it('swaps the inspector between the picked shape and the picked cue', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await userEvent.click(await screen.findByTestId('shape-track-bar'));
    expect(await screen.findByTestId('shape-inspector')).toBeInTheDocument();
    expect(screen.queryByTestId('cue-inspector')).not.toBeInTheDocument();

    // 자막을 고르면 도형 선택은 풀린다 — 속성 패널은 하나다.
    pressRow();
    expect(await screen.findByTestId('cue-inspector')).toBeInTheDocument();
    expect(screen.queryByTestId('shape-inspector')).not.toBeInTheDocument();
    expect(screen.getByTestId('shape-track')).not.toHaveAttribute('data-selected');
  });

  it('seeks to a keyframe from its diamond on the timeline', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await screen.findByTestId('shape-track');

    await userEvent.click(screen.getAllByTestId('shape-keyframe')[1]);
    expect(await screen.findByTestId('shape-inspector')).toBeInTheDocument();
    const video = screen.getByTestId('preview-player').querySelector('video');
    expect(video?.currentTime).toBe(2);
  });

  it('keeps baked drawing lines out of the cue list and timeline', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await screen.findByTestId('shape-track');

    // 도형 한 개가 여러 Dialogue 줄로 구워지지만, 편집 목록에는 사람이 쓴 큐만 남는다.
    expect(screen.getAllByTestId('event-row')).toHaveLength(1);
    expect(screen.getAllByTestId('timeline-cue')).toHaveLength(1);
  });

  it('bakes the shape into the document handed to the preview', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await screen.findByTestId('shape-track');

    await waitFor(() =>
      expect(screen.getByTestId('preview-player')).toHaveAttribute(
        'data-track',
        expect.stringContaining('cvp-shape:shape_1_rectangle')
      )
    );
    expect(screen.getByTestId('preview-player').getAttribute('data-track')).toContain(
      '\\p1'
    );
  });

  it('adds a keyframe after the last one at the current time', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await userEvent.click(await screen.findByTestId('shape-track-bar'));
    expect(screen.getAllByTestId('shape-keyframe')).toHaveLength(2);
    expect(screen.getAllByTestId('shape-keyframe-row')).toHaveLength(2);

    // 키프레임(0 · 2초) 밖의 시각에서도 끝 키프레임의 모양으로 더한다.
    const video = screen.getByTestId('preview-player').querySelector('video');
    if (!video) throw new Error('no video');
    video.currentTime = 5;
    fireEvent(video, new Event('seeked'));
    await userEvent.click(screen.getByTestId('shape-put-keyframe'));

    // 타임라인의 ◆ 와 속성 패널의 목록에 함께 보인다.
    expect(screen.getAllByTestId('shape-keyframe')).toHaveLength(3);
    expect(screen.getAllByTestId('shape-keyframe-row')).toHaveLength(3);
  });

  it('saves the body and the sidecar together', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();
    await screen.findByTestId('shape-track');

    await typeIntoCue('!');
    await userEvent.click(await screen.findByTestId('subtitle-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [{ass, shapes}] = onSave.mock.calls[0];
    expect(ass).toContain('첫 줄!');
    expect(toSidecar(shapes)).toMatchObject({
      version: 1,
      tracks: [{name: 'highlight'}],
    });
  });

  it('clears the sidecar when the last shape is deleted', async () => {
    fixture.shapes = fromSidecar(SIDECAR);
    renderEditor();

    await userEvent.click(await screen.findByTestId('shape-track-bar'));
    await userEvent.click(screen.getByTestId('shape-delete-track'));
    await userEvent.click(await screen.findByTestId('subtitle-save'));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    // 빈 트랙 목록은 사이드카가 없다는 뜻이다(host 가 지운다).
    expect(toSidecar(onSave.mock.calls[0][0].shapes)).toBeNull();
  });
});

describe('SubtitleEditor host contract', () => {
  const OTHER = SOURCE.replace('첫 줄', '다른 문서');

  it('reloads when the document key changes', async () => {
    const view = renderEditor();
    await typeIntoCue('!');
    await waitFor(() => expect(cueTextValue()).toBe('첫 줄!'));

    view.rerender(
      <SubtitleEditor {...editorProps({documentKey: 's2', initialAss: OTHER})} />
    );
    await waitFor(() =>
      expect(screen.getByTestId('cue-text')).toHaveTextContent('다른 문서')
    );
    // 새 문서를 연 것은 바뀜이 아니고 되돌릴 기록도 없다.
    expect(screen.queryByTestId('subtitle-save')).toBeDisabled();
    await userEvent.click(screen.getByTestId('subtitle-undo'));
    expect(screen.getByTestId('cue-text')).toHaveTextContent('다른 문서');
  });

  it('keeps edits when the host passes new text for the same document', async () => {
    const view = renderEditor();
    await typeIntoCue('!');
    await waitFor(() => expect(cueTextValue()).toBe('첫 줄!'));

    view.rerender(<SubtitleEditor {...editorProps({initialAss: OTHER})} />);
    expect(cueTextValue()).toBe('첫 줄!');
  });

  it('reports the dirty state to the host and clears it on save', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    await typeIntoCue('!');
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));

    await userEvent.click(screen.getByTestId('subtitle-save'));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
    expect(screen.getByTestId('subtitle-status')).toHaveTextContent('Saved');
  });

  it('saves from the keyboard', async () => {
    renderEditor();
    await typeIntoCue('!');

    fireEvent.keyDown(window, {key: 's', ctrlKey: true});
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  it('has no save button or save shortcut without onSave', async () => {
    renderEditor({onSave: undefined});
    await typeIntoCue('!');

    expect(screen.queryByTestId('subtitle-save')).toBeNull();
    // 가로채지 않은 Ctrl+S 는 브라우저 · host 의 몫으로 남는다.
    expect(fireEvent.keyDown(window, {key: 's', ctrlKey: true})).toBe(true);
    // 저장할 곳이 없으면 바뀜 · 저장됨도 말하지 않는다.
    expect(screen.queryByTestId('subtitle-status')).not.toBeInTheDocument();
  });

  it('does not save from the keyboard when read-only', async () => {
    renderEditor({readOnly: true});
    await typeIntoCue('!');

    fireEvent.keyDown(window, {key: 's', ctrlKey: true});
    expect(onSave).not.toHaveBeenCalled();
  });

  it('leaves room on the timeline to drag a cue later without a video', async () => {
    renderEditor({video: null});
    await screen.findByTestId('event-grid');
    const block = screen.getByTestId('timeline-cue');

    // 20px = 1초(기본 확대). 마지막 큐의 끝(3초)을 넘어 10초 뒤로 끈다.
    fireEvent.pointerDown(block, {clientX: 40, pointerId: 1});
    fireEvent.pointerMove(block, {clientX: 240, pointerId: 1});
    fireEvent.pointerUp(block, {clientX: 240, pointerId: 1});

    await waitFor(() => expect(cueTimes()).toEqual(['0:00:11.00', '0:00:13.00']));
  });

  it('draws an empty stage without a video', async () => {
    renderEditor({video: null});
    await screen.findByTestId('event-grid');

    expect(screen.queryByTestId('preview-player')).toBeNull();
    expect(screen.getByTestId('video-stage-box')).toContainElement(
      screen.getByTestId('shape-canvas')
    );
  });

  it('puts the host header content around the toolbar', async () => {
    renderEditor({
      headerStart: <span data-testid="host-title">clip.mp4</span>,
      headerEnd: <button type="button">Export</button>,
    });
    const header = await screen.findByTestId('subtitle-editor-header');
    expect(header).toContainElement(screen.getByTestId('host-title'));
    expect(header).toContainElement(screen.getByRole('button', {name: 'Export'}));
  });
});

describe('SubtitleEditor header and commands', () => {
  it('gives find, shift and replace a visible way in', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('subtitle-find'));
    expect(await screen.findByTestId('find-bar')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('subtitle-tools'));
    expect(await screen.findByTestId('tools-replace')).toHaveTextContent('Ctrl+H');
    await userEvent.click(screen.getByTestId('tools-shift-times'));
    expect(await screen.findByTestId('shift-times-dialog')).toBeInTheDocument();
  });

  it('lists host commands under the tools and runs them', async () => {
    const run = vi.fn();
    renderEditor({
      commands: [
        {id: 'export', label: 'Export SRT', group: 'File', shortcut: 'Mod+E', run},
      ],
    });
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('subtitle-tools'));
    const item = await screen.findByTestId('tools-export');
    expect(item).toHaveTextContent('Export SRT');
    expect(item).toHaveTextContent('Ctrl+E');
    expect(screen.getByText('File')).toBeInTheDocument();
    await userEvent.click(item);
    expect(run).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, {key: 'e', ctrlKey: true});
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('lets the editor win a shortcut both claim', async () => {
    const run = vi.fn();
    renderEditor({commands: [{id: 'mine', label: 'Mine', shortcut: 'Mod+S', run}]});
    await typeIntoCue('!');

    fireEvent.keyDown(window, {key: 's', ctrlKey: true});
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(run).not.toHaveBeenCalled();
  });

  it('hands Ctrl+S to the host when the editor cannot save', async () => {
    const run = vi.fn();
    renderEditor({
      onSave: undefined,
      commands: [{id: 'export', label: 'Export', shortcut: 'Mod+S', run}],
    });
    await screen.findByTestId('event-grid');

    expect(fireEvent.keyDown(window, {key: 's', ctrlKey: true})).toBe(false);
    expect(run).toHaveBeenCalled();
  });

  it('skips a disabled host command', async () => {
    const run = vi.fn();
    renderEditor({
      commands: [{id: 'off', label: 'Off', shortcut: 'Mod+E', disabled: true, run}],
    });
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'e', ctrlKey: true});
    expect(run).not.toHaveBeenCalled();
  });

  it('folds the properties panel and brings it back', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    const inspector = screen.getByTestId('subtitle-editor-inspector');
    await userEvent.click(screen.getByTestId('subtitle-inspector-toggle'));
    expect(inspector).toHaveAttribute('data-collapsed', 'true');
    expect(inspector.className).toContain('lg:hidden');

    await userEvent.click(screen.getByTestId('subtitle-inspector-toggle'));
    expect(inspector).not.toHaveAttribute('data-collapsed');
  });
});

describe('SubtitleEditor player bar', () => {
  const MULTI =
    SOURCE + 'Dialogue: 0,0:00:05.00,0:00:07.00,Default,,0000,0000,0000,,둘째 줄\n';

  it('plays without the browser controls, under its own bar', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    expect(screen.getByTestId('preview-player')).toHaveAttribute(
      'data-controls',
      'none'
    );
    const bar = screen.getByTestId('subtitle-editor-stage-bar');
    expect(within(bar).getByTestId('player-bar')).toBeInTheDocument();
    expect(within(bar).getByTestId('shape-draw-menu')).toBeInTheDocument();
  });

  it('goes to the next and the previous cue and picks it', async () => {
    fixture.ass = MULTI;
    renderEditor();
    await screen.findByTestId('event-grid');
    const video = screen.getByTestId('preview-video') as HTMLVideoElement;

    await userEvent.click(screen.getByTestId('player-next-cue'));
    expect(video.currentTime).toBe(1);
    expect(cueTextValue(await screen.findByTestId('cue-text-editor'))).toBe('첫 줄');

    await userEvent.click(screen.getByTestId('player-next-cue'));
    expect(video.currentTime).toBe(5);
    await waitFor(() => expect(cueTextValue()).toBe('둘째 줄'));

    await userEvent.click(screen.getByTestId('player-previous-cue'));
    expect(video.currentTime).toBe(1);
  });

  it('steps one frame with , and . unless typing', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    const video = screen.getByTestId('preview-video') as HTMLVideoElement;
    video.currentTime = 1;

    fireEvent.keyDown(window, {key: '.'});
    expect(video.currentTime).toBeCloseTo(1 + 1 / 30, 5);
    fireEvent.keyDown(window, {key: ','});
    expect(video.currentTime).toBeCloseTo(1, 5);

    pressRow();
    fireEvent.keyDown(await screen.findByTestId('cue-text-editor'), {key: '.'});
    expect(video.currentTime).toBeCloseTo(1, 5);
  });
});

describe('SubtitleEditor position fields', () => {
  it('keeps the text box chips and the position fields in step', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    pressRow();
    const editor = await screen.findByTestId('cue-text-editor');

    await userEvent.type(screen.getByTestId('cue-position-x'), '100{Enter}');
    await waitFor(() =>
      expect(cueTextValue()).toMatch(/^\{\\pos\(100,[\d.]+\)\}첫 줄$/)
    );
    expect(within(editor).getByTestId('cue-text-chip')).toHaveTextContent(
      /^Position 100,/
    );

    // 글 상자에서 칩을 지우면 입력칸이 비고 스타일 값으로 돌아간다.
    selectCueText(cueTextValue().indexOf('}') + 1, undefined, editor);
    await userEvent.keyboard('{Backspace}');
    await waitFor(() => expect(screen.getByTestId('cue-position-x')).toHaveValue(''));
    expect(screen.getByTestId('cue-position-source')).toHaveAttribute(
      'data-source',
      'style'
    );
  });
});

describe('SubtitleEditor anchor handles', () => {
  it('drops a dragged anchor where the position fields say it is', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 640,
      bottom: 360,
      width: 640,
      height: 360,
      toJSON: () => ({}),
    } as DOMRect);
    try {
      renderEditor();
      await screen.findByTestId('event-grid');
      // 첫 줄(1–3초)이 보이는 자리로 가서 고른다.
      await userEvent.click(screen.getByTestId('player-next-cue'));
      const handle = await screen.findByTestId('cue-anchor');
      expect(handle).toHaveAttribute('data-selected', 'true');

      fireEvent.pointerDown(handle, {
        button: 0,
        clientX: 100,
        clientY: 100,
        pointerId: 1,
      });
      fireEvent.pointerMove(handle, {clientX: 120, clientY: 90, pointerId: 1});
      fireEvent.pointerUp(handle, {clientX: 120, clientY: 90, pointerId: 1});

      await waitFor(() =>
        expect(screen.getByTestId('cue-position-x')).toHaveValue(
          screen.getByTestId('cue-anchor').dataset.x
        )
      );
      expect(screen.getByTestId('cue-position-y')).toHaveValue(
        screen.getByTestId('cue-anchor').dataset.y
      );
      expect(cueTextValue()).toMatch(/^\{\\pos\(\d+,\d+\)\}첫 줄$/);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('hides the handles while drawing a shape', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');
    await userEvent.click(screen.getByTestId('player-next-cue'));
    expect(await screen.findByTestId('cue-anchors')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('shape-draw-menu'));
    await userEvent.click(await screen.findByTestId('shape-tool-rectangle'));
    expect(screen.queryByTestId('cue-anchors')).toBeNull();
  });
});

describe('SubtitleEditor command palette', () => {
  it('opens with Ctrl+K and runs a command by a few letters', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'k', ctrlKey: true});
    const input = await screen.findByTestId('command-palette-input');
    // 명령 찾기 자신은 목록에 없다.
    expect(screen.queryByTestId('palette-palette')).toBeNull();
    await userEvent.type(input, 'styles tab{Enter}');

    await waitFor(() =>
      expect(screen.getByTestId('inspector-tab-styles')).toHaveAttribute(
        'data-state',
        'active'
      )
    );
    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  it('reaches the palette from the header and the tools menu, dimming what cannot run', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.click(screen.getByTestId('subtitle-tools'));
    expect(await screen.findByTestId('tools-palette')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByTestId('subtitle-command-palette'));
    expect(await screen.findByTestId('palette-delete-cue')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByTestId('palette-draw-rectangle')).not.toHaveAttribute(
      'aria-disabled'
    );
  });

  it('runs host commands too', async () => {
    const help = vi.fn();
    renderEditor({
      commands: [{id: 'help', label: 'Open help', group: 'Support', run: help}],
    });
    await screen.findByTestId('event-grid');

    fireEvent.keyDown(window, {key: 'k', metaKey: true});
    await userEvent.type(
      await screen.findByTestId('command-palette-input'),
      'help{Enter}'
    );
    await waitFor(() => expect(help).toHaveBeenCalled());
  });
});

// Radix 는 열린 층(메뉴 · 대화상자 · 말풍선)을 한 목록으로 센다. 마지막 층이 닫힐 때 body 의 pointer-events 를
// 되돌리고, Escape 는 맨 위 층만 받는다. 층마다 목록을 따로 가지면(dismissable-layer 가 여러 벌 설치되면) 이 둘이
// 어긋난다(src/dependencies.test.ts).
describe('SubtitleEditor layers', () => {
  // 앞 시험이 남긴 값이 다음 시험의 "원래 값" 이 되지 않게 한다.
  beforeEach(() => {
    document.body.style.pointerEvents = '';
  });

  /** 대화상자와 메뉴가 모두 닫힌 뒤 줄을 더한다. body 에 `none` 이 남으면 user-event 가 클릭을 거절한다. */
  async function addCueAfterLayersClose(rowsBefore: number) {
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(document.body.style.pointerEvents).not.toBe('none');
    await userEvent.click(screen.getByTestId('cue-add'));
    expect(screen.getAllByTestId('event-row')).toHaveLength(rowsBefore + 1);
  }

  it('takes clicks again after the dialog opened from the row menu is applied', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.contextMenu(screen.getByTestId('event-row'));
    await userEvent.click(await screen.findByTestId('event-shift-times'));
    await userEvent.click(await screen.findByTestId('shift-apply'));

    await addCueAfterLayersClose(1);
  });

  it('takes clicks again after the dialog opened from the row menu is dismissed', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    fireEvent.contextMenu(screen.getByTestId('event-row'));
    await userEvent.click(await screen.findByTestId('event-shift-times'));
    await screen.findByTestId('shift-times-dialog');
    await userEvent.keyboard('{Escape}');

    await addCueAfterLayersClose(1);
  });

  // 메뉴를 연 채 단축키로 대화상자를 연다. 메뉴는 대화상자 아래에 남고, Escape 가 위에서부터 하나씩 닫는다.
  it('takes clicks again after a shortcut opens a dialog over an open menu', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    pressRow();
    await userEvent.click(await screen.findByTestId('cue-row-menu'));
    await screen.findByTestId('cue-row-duplicate');
    fireEvent.keyDown(window, {key: 'k', ctrlKey: true});
    await screen.findByTestId('command-palette');
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('{Escape}');

    await addCueAfterLayersClose(1);
  });

  // 말풍선은 대화상자보다 먼저 열린 층이다. Escape 는 나중에 열린 대화상자가 받는다.
  it('closes a dialog with one Escape while a tooltip is showing', async () => {
    renderEditor();
    await screen.findByTestId('event-grid');

    await userEvent.hover(screen.getByTestId('subtitle-command-palette'));
    await screen.findByRole('tooltip');
    fireEvent.keyDown(window, {key: 'i', ctrlKey: true});
    await screen.findByTestId('shift-times-dialog');
    await userEvent.keyboard('{Escape}');

    // 닫히면 곧바로 끝난다. 닫히지 않을 때 시험 제한 시간보다 먼저 이 단언이 실패하도록 예산을 줄인다.
    await waitFor(
      () => expect(screen.queryByTestId('shift-times-dialog')).not.toBeInTheDocument(),
      {timeout: 2_000}
    );
  });
});
