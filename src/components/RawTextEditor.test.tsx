import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {parseAssDocument, serializeAssDocument} from '@/lib/document';

import RawTextEditor from '@/components/RawTextEditor';

// CodeMirror 는 contenteditable 이라 jsdom 에서 다루기 어려워 textarea 로 대체한다.
vi.mock('@uiw/react-codemirror', () => ({
  default: ({
    value,
    onChange,
    editable,
    theme,
  }: {
    value: string;
    onChange?: (v: string) => void;
    editable?: boolean;
    theme?: string;
  }) => (
    <textarea
      data-testid="raw-source"
      data-theme={theme}
      value={value}
      readOnly={editable === false}
      onChange={e => onChange?.(e.target.value)}
    />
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

const DOC = parseAssDocument(SOURCE);

describe('RawTextEditor', () => {
  it('shows the serialized document', () => {
    render(<RawTextEditor doc={DOC} />);
    expect(screen.getByTestId('raw-source')).toHaveValue(serializeAssDocument(DOC));
  });

  it('keeps apply disabled until the source is touched', async () => {
    render(<RawTextEditor doc={DOC} />);
    expect(screen.getByTestId('raw-apply')).toBeDisabled();

    await userEvent.type(screen.getByTestId('raw-source'), ' ');
    expect(screen.getByTestId('raw-apply')).toBeEnabled();
    expect(screen.getByTestId('raw-dirty')).toBeInTheDocument();
  });

  it('parses on apply and hands the document back', async () => {
    const onApply = vi.fn();
    render(<RawTextEditor doc={DOC} onApply={onApply} />);

    // userEvent.type 은 `[`·`{` 를 키 문법으로 읽으므로 문서 전체 치환에는 쓸 수 없다.
    fireEvent.change(screen.getByTestId('raw-source'), {
      target: {value: SOURCE.replace('첫 줄', '고친 줄')},
    });
    await userEvent.click(screen.getByTestId('raw-apply'));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].cues[0].text).toBe('고친 줄');
  });

  it('does not push edits out on every keystroke', async () => {
    const onApply = vi.fn();
    render(<RawTextEditor doc={DOC} onApply={onApply} />);
    await userEvent.type(screen.getByTestId('raw-source'), 'broken');
    // 타이핑 도중의 불완전한 상태가 미리보기로 새면 안 된다.
    expect(onApply).not.toHaveBeenCalled();
  });

  it('reverts to the document as it stands', async () => {
    render(<RawTextEditor doc={DOC} />);
    const source = screen.getByTestId('raw-source');

    await userEvent.type(source, 'junk');
    await userEvent.click(screen.getByTestId('raw-revert'));
    expect(source).toHaveValue(serializeAssDocument(DOC));
    expect(screen.queryByTestId('raw-dirty')).not.toBeInTheDocument();
  });

  it('follows the document when it changes elsewhere and the source is untouched', async () => {
    const {rerender} = render(<RawTextEditor doc={DOC} />);
    const edited = {
      ...DOC,
      cues: DOC.cues.map(cue => ({...cue, text: '다른 곳에서 고침'})),
    };

    rerender(<RawTextEditor doc={edited} />);
    await waitFor(() =>
      expect(screen.getByTestId('raw-source')).toHaveValue(serializeAssDocument(edited))
    );
  });

  it('keeps local source edits when the document changes underneath', async () => {
    const {rerender} = render(<RawTextEditor doc={DOC} />);
    await userEvent.type(screen.getByTestId('raw-source'), '; local');

    const edited = {
      ...DOC,
      cues: DOC.cues.map(cue => ({...cue, text: '다른 곳에서 고침'})),
    };
    rerender(<RawTextEditor doc={edited} />);

    expect(screen.getByTestId('raw-source')).toHaveValue(
      `${serializeAssDocument(DOC)}; local`
    );
  });

  it('makes the source read-only when asked', () => {
    render(<RawTextEditor doc={DOC} readOnly />);
    expect(screen.getByTestId('raw-source')).toHaveAttribute('readonly');
    expect(screen.getByTestId('raw-apply')).toBeDisabled();
  });

  it('draws the source in the color scheme the host passes', () => {
    render(<RawTextEditor doc={parseAssDocument(SOURCE)} colorScheme="dark" />);
    expect(screen.getByTestId('raw-source')).toHaveAttribute('data-theme', 'dark');
  });
});
