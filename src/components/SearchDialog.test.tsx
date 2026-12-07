import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import SearchDialog from '@/components/SearchDialog';

describe('SearchDialog', () => {
  it('reports every option change as one set of options', async () => {
    const onOptionsChange = vi.fn();
    render(<SearchDialog open onOptionsChange={onOptionsChange} />);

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
    render(<SearchDialog open mode="find" />);
    expect(screen.queryByTestId('search-replacement')).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-replace-all')).not.toBeInTheDocument();
  });

  it('offers replacement controls in replace mode', () => {
    render(<SearchDialog open mode="replace" />);
    expect(screen.getByTestId('search-replacement')).toBeInTheDocument();
    expect(screen.getByTestId('search-replace-all')).toBeInTheDocument();
  });

  it('counts the matches it was handed', async () => {
    render(<SearchDialog open matchCount={4} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(screen.getByTestId('search-status')).toHaveTextContent('4');
  });

  it('says so when nothing matches', async () => {
    render(<SearchDialog open matchCount={0} />);
    await userEvent.type(screen.getByTestId('search-query'), '가');
    expect(screen.getByTestId('search-status')).toHaveTextContent('No matches.');
  });

  it('shows a broken pattern instead of searching with it', async () => {
    render(<SearchDialog open error="Invalid group" />);
    await userEvent.type(screen.getByTestId('search-query'), '(');

    expect(screen.getByTestId('search-status')).toHaveTextContent('Invalid group');
    expect(screen.getByTestId('search-next')).toBeDisabled();
  });

  it('keeps the buttons off until something is typed', () => {
    render(<SearchDialog open />);
    expect(screen.getByTestId('search-next')).toBeDisabled();
    expect(screen.getByTestId('search-select-all')).toBeDisabled();
  });

  it('walks forward on enter and backward on shift plus enter', async () => {
    const onFindNext = vi.fn();
    render(<SearchDialog open onFindNext={onFindNext} />);

    await userEvent.type(screen.getByTestId('search-query'), '가{Enter}');
    expect(onFindNext).toHaveBeenLastCalledWith(false);

    await userEvent.type(screen.getByTestId('search-query'), '{Shift>}{Enter}{/Shift}');
    expect(onFindNext).toHaveBeenLastCalledWith(true);
  });

  it('passes the replacement text through', async () => {
    const onReplaceAll = vi.fn();
    render(<SearchDialog open mode="replace" onReplaceAll={onReplaceAll} />);

    await userEvent.type(screen.getByTestId('search-query'), '가');
    await userEvent.type(screen.getByTestId('search-replacement'), '나');
    await userEvent.click(screen.getByTestId('search-replace-all'));

    expect(onReplaceAll).toHaveBeenCalledWith('나');
  });

  it('locks the replacement half when read-only', async () => {
    render(<SearchDialog open mode="replace" readOnly />);
    await userEvent.type(screen.getByTestId('search-query'), '가');

    expect(screen.getByTestId('search-replace-all')).toBeDisabled();
    // 찾기는 읽기 전용이라도 막을 이유가 없다.
    expect(screen.getByTestId('search-next')).toBeEnabled();
  });
});
