import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {EditorView} from '@codemirror/view';

import App from '~/App';
import {setTheme} from '~/chrome/theme';
import {i18n} from '~/i18n';
import {closeSession, sessionStore} from '~/store/session';

/** 편집기 글 상자(CodeMirror)의 값. `\N` 은 상자 안에서 줄바꿈이다. */
function cueTextValue(): string {
  const view = EditorView.findFromDOM(screen.getByTestId('cue-text-editor'));
  return (view?.state.doc.toString() ?? '').replace(/\n/g, '\\N');
}

/** 글 상자의 끝에 글을 친다. */
async function typeCueText(el: HTMLElement, text: string) {
  const view = EditorView.findFromDOM(el);
  view?.focus();
  view?.dispatch({selection: {anchor: view.state.doc.length}});
  await userEvent.type(el, text, {skipClick: true});
}

// 자막 렌더러(jassub)는 워커 · wasm 을 띄운다. 데모 시험의 관심사가 아니다.
vi.mock('jassub', () => ({
  default: class {
    ready = Promise.resolve();
    renderer = {setTrack: async () => {}};
    destroy = async () => {};
  },
}));

const ASS = `[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,첫 줄
`;
const SRT = `1
00:00:01,000 --> 00:00:02,500
안녕하세요

2
00:00:03,000 --> 00:00:04,000
둘째 줄
`;
const SIDECAR = JSON.stringify({
  version: 1,
  tracks: [
    {
      id: 'shape_1_rectangle',
      kind: 'rectangle',
      name: 'box',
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
            {x: 10, y: 10},
          ],
        },
      ],
    },
  ],
});

const file = (name: string, text = '', type = '') => new File([text], name, {type});

/** 위 띠의 "파일 열기" 로 고른 것처럼 넣는다. */
async function open(...files: File[]) {
  await userEvent.upload(screen.getByTestId('file-input'), files, {applyAccept: false});
}

/** 내려받은 파일 이름. `<a download>` 를 누를 때마다 남긴다. */
let downloads: string[] = [];

beforeEach(() => {
  downloads = [];
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test-${++n}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    if (this.download) downloads.push(this.download);
  });
});

afterEach(() => {
  act(() => closeSession(sessionStore));
  vi.restoreAllMocks();
  vi.useRealTimers();
  setTheme('system');
  void i18n.changeLanguage('ko');
});

describe('App', () => {
  it('shows the drop hint when nothing is open', () => {
    render(<App />);
    expect(screen.getByRole('heading', {name: '자막 편집기'})).toBeInTheDocument();
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
  });

  it('links the CVP logo and the repository', () => {
    render(<App />);
    expect(screen.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
      'href',
      'https://www.cvp.run'
    );
    expect(screen.getByRole('link', {name: 'GitHub 저장소'})).toHaveAttribute(
      'href',
      'https://github.com/cvprun/cvp-subtitle'
    );
  });

  it('switches the language and the theme from the icon menus', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('combobox', {name: '테마'}));
    await user.click(screen.getByRole('option', {name: '어둡게'}));
    expect(document.documentElement).toHaveClass('dark');

    await user.click(screen.getByRole('combobox', {name: '언어'}));
    await user.click(screen.getByRole('option', {name: 'English'}));
    expect(await screen.findByRole('combobox', {name: 'Language'})).toBeInTheDocument();
  });
});

describe('App files', () => {
  it('converts an SRT file and lists its cues in the editor', async () => {
    render(<App />);
    await open(file('talk.srt', SRT));

    expect(await screen.findAllByTestId('event-row')).toHaveLength(2);
    expect(screen.getByTestId('session-names')).toHaveTextContent('talk');
    expect(screen.getByTestId('session-names')).toHaveTextContent('동영상 없음');
    expect(await screen.findByText(/SRT 에서 ASS 로 바꿔/)).toBeInTheDocument();
  });

  it('starts an empty subtitle when only a video is dropped', async () => {
    render(<App />);
    await open(file('clip.webm', '', 'video/webm'));

    expect(await screen.findByTestId('event-grid-empty')).toBeInTheDocument();
    expect(screen.getByTestId('session-names')).toHaveTextContent('clip');
    expect(screen.getByTestId('preview-video')).toHaveAttribute('src', 'blob:test-1');
  });

  it('opens a video and a subtitle with its shapes in one drop', async () => {
    render(<App />);
    await open(
      file('clip.webm', '', 'video/webm'),
      file('talk.ass', ASS),
      file('talk.shapes.json', SIDECAR)
    );

    expect(await screen.findAllByTestId('event-row')).toHaveLength(1);
    expect(screen.getByTestId('shape-track')).toHaveTextContent('box');
    expect(screen.getByTestId('session-names')).toHaveTextContent('clip.webm');
  });

  it('reports the files it did not open', async () => {
    render(<App />);
    await open(file('notes.txt', 'hi', 'text/plain'));
    expect(await screen.findByText(/notes\.txt \(모르는 형식\)/)).toBeInTheDocument();
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
  });

  it('opens a file dropped anywhere on the window', async () => {
    render(<App />);
    const data = {
      types: ['Files'],
      files: [file('talk.srt', SRT)],
      items: [],
      dropEffect: 'none',
    };
    fireEvent.dragEnter(window, {dataTransfer: data});
    expect(screen.getByTestId('drop-overlay')).toBeInTheDocument();
    fireEvent.drop(window, {dataTransfer: data});

    expect(await screen.findAllByTestId('event-row')).toHaveLength(2);
    expect(screen.queryByTestId('drop-overlay')).toBeNull();
  });
});

describe('App editing', () => {
  /** 첫 줄을 골라 글자를 더한다. */
  async function editFirstCue(text: string) {
    fireEvent.pointerDown((await screen.findAllByTestId('event-row'))[0], {
      pointerType: 'mouse',
    });
    await typeCueText(await screen.findByTestId('cue-text-editor'), text);
  }

  it('folds the top bar into the editor header, with no save button', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await screen.findAllByTestId('event-row');

    const header = screen.getByTestId('subtitle-editor-header');
    expect(
      within(header).getByRole('heading', {name: '자막 편집기'})
    ).toBeInTheDocument();
    expect(within(header).getByTestId('file-menu')).toBeInTheDocument();
    expect(within(header).getByTestId('session-names')).toHaveTextContent('talk');
    expect(within(header).getByTestId('export')).toBeInTheDocument();
    // 빈 화면의 위 띠는 그리지 않는다.
    expect(screen.getAllByRole('heading', {name: '자막 편집기'})).toHaveLength(1);
    expect(screen.queryByTestId('subtitle-save')).toBeNull();
  });

  it('marks an edit as not exported until it is exported', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    render(<App />);
    await open(file('talk.ass', ASS));
    expect(screen.queryByTestId('unexported')).toBeNull();

    await editFirstCue('!');
    expect(await screen.findByTestId('unexported')).toBeInTheDocument();

    // Ctrl/⌘+S 는 내보내기다.
    fireEvent.keyDown(window, {key: 's', ctrlKey: true});
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(downloads).toEqual(['talk.ass']);
    await waitFor(() => expect(screen.queryByTestId('unexported')).toBeNull());
  });

  it('opens files, a new subtitle and samples from the File menu', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await screen.findAllByTestId('event-row');

    await userEvent.click(screen.getByTestId('file-menu'));
    expect(await screen.findByTestId('add-files')).toBeInTheDocument();
    expect(screen.getByTestId('sample-menu')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('new-subtitle'));
    expect(await screen.findByTestId('event-grid-empty')).toBeInTheDocument();
  });

  it('puts the demo commands in the editor tools menu', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await screen.findAllByTestId('event-row');

    await userEvent.click(screen.getByTestId('subtitle-tools'));
    expect(await screen.findByTestId('tools-export')).toBeInTheDocument();
    expect(screen.getByTestId('tools-language-en')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('tools-theme-dark'));
    expect(document.documentElement).toHaveClass('dark');
  });

  it('exports the subtitle and its shapes, then clears the mark', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    render(<App />);
    await open(file('talk.ass', ASS), file('talk.shapes.json', SIDECAR));
    await editFirstCue('!');

    await userEvent.click(screen.getByTestId('export'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(downloads).toEqual(['talk.ass', 'talk.shapes.json']);
    await waitFor(() => expect(screen.queryByTestId('unexported')).toBeNull());
  });

  it('exports only the subtitle when there are no shapes', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    render(<App />);
    await open(file('talk.srt', SRT));
    await screen.findAllByTestId('event-row');

    await userEvent.click(screen.getByTestId('export'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(downloads).toEqual(['talk.ass']);
  });

  it('asks before another subtitle replaces unexported changes', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await editFirstCue('!');

    await open(file('other.srt', SRT));
    const dialog = await screen.findByTestId('confirm-dialog');
    expect(dialog).toHaveTextContent('다른 자막을 여시겠습니까?');

    await userEvent.click(within(dialog).getByRole('button', {name: '취소'}));
    expect(screen.getAllByTestId('event-row')).toHaveLength(1);

    await open(file('other.srt', SRT));
    await userEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(screen.getAllByTestId('event-row')).toHaveLength(2));
  });

  it('swaps the video without asking and keeps the subtitle', async () => {
    render(<App />);
    await open(file('talk.ass', ASS), file('a.webm', '', 'video/webm'));
    await editFirstCue('!');

    await open(file('b.webm', '', 'video/webm'));
    await waitFor(() =>
      expect(screen.getByTestId('session-names')).toHaveTextContent('b.webm')
    );
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
    expect(cueTextValue()).toBe('첫 줄!');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-1');
  });

  it('starts a new subtitle right away when nothing would be lost', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await screen.findAllByTestId('event-row');

    await userEvent.click(screen.getByTestId('file-menu'));
    await userEvent.click(await screen.findByTestId('new-subtitle'));
    expect(await screen.findByTestId('event-grid-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
  });

  it('asks before a new subtitle replaces unexported changes', async () => {
    render(<App />);
    await open(file('talk.ass', ASS));
    await editFirstCue('!');

    await userEvent.click(screen.getByTestId('file-menu'));
    await userEvent.click(await screen.findByTestId('new-subtitle'));
    expect(await screen.findByTestId('confirm-dialog')).toHaveTextContent(
      '새 자막을 시작하시겠습니까?'
    );
  });
});
