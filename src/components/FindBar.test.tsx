import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import FindBar from '@/components/FindBar';

describe('FindBar', () => {
  it('reports every option change as one set of options', async () => {
    const onOptionsChange = vi.fn();
    render(<FindBar onOptionsChange={onOptionsChange} />);

    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(onOptionsChange).toHaveBeenLastCalledWith({
      query: '가',
      field: 'text',
      matchCase: false,
      useRegex: false,
    });

    await userEvent.click(screen.getByTestId('search-match-case'));
    expect(onOptionsChange).toHaveBeenLastCalledWith({
      query: '가',
      field: 'text',
      matchCase: true,
      useRegex: false,
    });
  });

  it('hides the replacement half in find mode', () => {
    render(<FindBar mode="find" />);
    expect(screen.queryByTestId('search-replacement')).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-replace-all')).not.toBeInTheDocument();
  });

  it('offers replacement controls in replace mode', () => {
    render(<FindBar mode="replace" />);
    expect(screen.getByTestId('search-replacement')).toBeInTheDocument();
    expect(screen.getByTestId('search-replace-all')).toBeInTheDocument();
  });

  it('counts the matches it was handed', async () => {
    render(<FindBar matchCount={4} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(screen.getByTestId('search-status')).toHaveTextContent('4');
  });

  it('says so when nothing matches', async () => {
    render(<FindBar matchCount={0} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(screen.getByTestId('search-status')).toHaveTextContent('No matches');
  });

  it('shows a broken pattern instead of searching with it', async () => {
    render(<FindBar error="Invalid group" />);
    await userEvent.type(screen.getByTestId('search-query'), '(');

    expect(screen.getByTestId('search-status')).toHaveTextContent('Invalid group');
    expect(screen.getByTestId('search-next')).toBeDisabled();
  });

  it('keeps the buttons off until something is typed', () => {
    render(<FindBar />);
    expect(screen.getByTestId('search-next')).toBeDisabled();
    expect(screen.getByTestId('search-select-all')).toBeDisabled();
  });

  it('walks forward on enter and backward on shift plus enter', async () => {
    const onFindNext = vi.fn();
    render(<FindBar matchCount={2} onFindNext={onFindNext} />);

    await userEvent.type(screen.getByTestId('search-query'), '가{Enter}');
    expect(onFindNext).toHaveBeenLastCalledWith(false);

    await userEvent.type(screen.getByTestId('search-query'), '{Shift>}{Enter}{/Shift}');
    expect(onFindNext).toHaveBeenLastCalledWith(true);
  });

  it('passes the replacement text through', async () => {
    const onReplaceAll = vi.fn();
    render(<FindBar mode="replace" matchCount={1} onReplaceAll={onReplaceAll} />);

    await userEvent.type(screen.getByTestId('search-query'), '가');
    await userEvent.type(screen.getByTestId('search-replacement'), '나');
    await userEvent.click(screen.getByTestId('search-replace-all'));

    expect(onReplaceAll).toHaveBeenCalledWith('나');
  });

  it('locks the replacement half when read-only', async () => {
    render(<FindBar mode="replace" matchCount={1} readOnly />);
    await userEvent.type(screen.getByTestId('search-query'), '가');

    expect(screen.getByTestId('search-replace-all')).toBeDisabled();
    // 찾기는 읽기 전용이라도 막을 이유가 없다.
    expect(screen.getByTestId('search-next')).toBeEnabled();
  });

  it('says which match the active row is', async () => {
    render(<FindBar matchCount={5} matchPosition={2} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(screen.getByTestId('search-status')).toHaveTextContent('2/5');
  });

  it('focuses the query when it opens', () => {
    render(<FindBar />);
    expect(screen.getByTestId('search-query')).toHaveFocus();
  });

  it('closes on Escape from either field', async () => {
    const onClose = vi.fn();
    render(<FindBar mode="replace" onClose={onClose} />);
    await userEvent.type(screen.getByTestId('search-query'), '{Escape}');
    await userEvent.type(screen.getByTestId('search-replacement'), '{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens and folds the replace row', async () => {
    const onModeChange = vi.fn();
    const {rerender} = render(<FindBar mode="find" onModeChange={onModeChange} />);
    await userEvent.click(screen.getByTestId('search-toggle-replace'));
    expect(onModeChange).toHaveBeenLastCalledWith('replace');

    rerender(<FindBar mode="replace" onModeChange={onModeChange} />);
    await userEvent.click(screen.getByTestId('search-toggle-replace'));
    expect(onModeChange).toHaveBeenLastCalledWith('find');
  });

  it('replaces the current match on Enter in the replacement', async () => {
    const onReplace = vi.fn();
    render(<FindBar mode="replace" matchCount={1} onReplace={onReplace} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    await userEvent.type(screen.getByTestId('search-replacement'), '나{Enter}');
    expect(onReplace).toHaveBeenCalledWith('나');
  });
});
