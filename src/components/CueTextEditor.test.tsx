import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {describe, expect, it, vi} from 'vitest';

import CueTextEditor from '@/components/CueTextEditor';
import {cueTextView, cueTextValue, selectCueText, typeCueText} from '@/test/cue-text';

const TAGGED = '{\\b1}굵게{\\b0}, {\\pos(24,300)}글';

/** 값을 들고 있는 부모. 실제 편집기처럼 `onChange` 를 값으로 되돌린다. */
function Harness({initial, onValue}: {initial: string; onValue?: (v: string) => void}) {
  const [value, setValue] = useState(initial);
  return (
    <CueTextEditor
      value={value}
      onChange={next => {
        setValue(next);
        onValue?.(next);
      }}
    />
  );
}

function chips() {
  return screen.queryAllByTestId('cue-text-chip');
}

describe('CueTextEditor', () => {
  it('folds tag blocks into named chips and keeps the source', () => {
    render(<CueTextEditor value={TAGGED} />);
    expect(chips().map(chip => chip.textContent)).toEqual([
      'Bold',
      'Bold off',
      'Position 24,300',
    ]);
    expect(chips()[2]).toHaveAttribute('title', '{\\pos(24,300)}');
    expect(cueTextValue()).toBe(TAGGED);
  });

  it('shows hard breaks as lines and soft breaks and hard spaces as chips', () => {
    render(<CueTextEditor value={'첫\\N둘\\n셋\\h넷'} />);
    expect(cueTextView().state.doc.lines).toBe(2);
    expect(chips().map(chip => chip.dataset.chipKind)).toEqual([
      'softBreak',
      'hardSpace',
    ]);
  });

  it('names comment blocks and unknown tags', () => {
    render(<CueTextEditor value={'{메모}글{\\zz9}'} />);
    expect(chips().map(chip => chip.textContent)).toEqual(['Note: 메모', '\\zz9']);
  });

  it('keeps every tag in place when only the words change', async () => {
    const onValue = vi.fn();
    render(<Harness initial={TAGGED} onValue={onValue} />);
    // '굵게' 뒤에 글자를 넣는다.
    selectCueText(7);
    await userEvent.keyboard('!');
    // 마지막 글자를 지운다(앞에서 한 글자가 늘었다).
    selectCueText(TAGGED.length + 1);
    await userEvent.keyboard('{Backspace}');
    expect(onValue).toHaveBeenLastCalledWith('{\\b1}굵게!{\\b0}, {\\pos(24,300)}');
  });

  it('deletes a chip as a whole with Backspace', async () => {
    const onValue = vi.fn();
    render(<Harness initial={TAGGED} onValue={onValue} />);
    // '글' 바로 앞(위치 칩 뒤)에서 지운다.
    selectCueText(TAGGED.length - 1);
    await userEvent.keyboard('{Backspace}');
    expect(onValue).toHaveBeenLastCalledWith('{\\b1}굵게{\\b0}, 글');
  });

  it('shows the source when asked, with the same value', () => {
    const {rerender} = render(<CueTextEditor value={TAGGED} />);
    expect(chips()).toHaveLength(3);
    rerender(<CueTextEditor value={TAGGED} showRaw />);
    expect(chips()).toHaveLength(0);
    expect(screen.getByTestId('cue-text-editor')).toHaveTextContent(TAGGED);
    expect(cueTextValue()).toBe(TAGGED);
  });

  it('takes a new value from outside without reporting it back', () => {
    const onChange = vi.fn();
    const {rerender} = render(<CueTextEditor value="하나" onChange={onChange} />);
    rerender(<CueTextEditor value={'둘\\N셋'} onChange={onChange} />);
    expect(cueTextValue()).toBe('둘\\N셋');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('commits on Enter, breaks the line on Shift+Enter and leaves on Escape', async () => {
    const onValue = vi.fn();
    const onCommit = vi.fn();
    const onLeave = vi.fn();
    render(
      <CueTextEditor
        value="첫줄"
        onChange={onValue}
        onCommit={onCommit}
        onLeave={onLeave}
      />
    );
    selectCueText(1);
    await userEvent.keyboard('{Enter}');
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onValue).not.toHaveBeenCalled();

    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onValue).toHaveBeenLastCalledWith('첫\\N줄');

    await userEvent.keyboard('{Escape}');
    expect(onLeave).toHaveBeenCalled();
  });

  it('waits for Korean composition to end before reporting', async () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn();
      const onCommit = vi.fn();
      render(<CueTextEditor value="" onChange={onChange} onCommit={onCommit} />);
      const view = cueTextView();
      const el = screen.getByTestId('cue-text-editor');
      // 조합 중이라고 보이게 한다(jsdom 은 조합을 흉내 내지 못한다).
      Object.defineProperty(view, 'composing', {configurable: true, value: true});
      view.dispatch({changes: {from: 0, insert: '한'}});
      fireEvent.keyDown(el, {key: 'Enter', isComposing: true});
      expect(onChange).not.toHaveBeenCalled();
      expect(onCommit).not.toHaveBeenCalled();

      Object.defineProperty(view, 'composing', {configurable: true, value: false});
      fireEvent.compositionEnd(el);
      await act(async () => {
        vi.runAllTimers();
      });
      expect(onChange).toHaveBeenCalledWith('한');
    } finally {
      vi.useRealTimers();
    }
  });

  it('is read-only when asked', () => {
    render(<CueTextEditor value="글" readOnly />);
    expect(screen.getByTestId('cue-text-editor')).toHaveAttribute(
      'contenteditable',
      'false'
    );
  });

  it('types at the end like a text field', async () => {
    const onValue = vi.fn();
    render(<Harness initial={'첫\\N둘'} onValue={onValue} />);
    await typeCueText(screen.getByTestId('cue-text-editor'), '!');
    expect(onValue).toHaveBeenLastCalledWith('첫\\N둘!');
  });
});
