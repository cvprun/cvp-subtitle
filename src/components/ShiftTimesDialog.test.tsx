import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ShiftTimesDialog from '@/components/ShiftTimesDialog';

describe('ShiftTimesDialog', () => {
  it('shifts forward by the time typed in', async () => {
    const onApply = vi.fn();
    render(<ShiftTimesDialog open onApply={onApply} />);

    await userEvent.clear(screen.getByTestId('shift-amount'));
    await userEvent.type(screen.getByTestId('shift-amount'), '0:00:02.50');
    await userEvent.click(screen.getByTestId('shift-apply'));

    expect(onApply).toHaveBeenCalledWith(2.5, 'all', 'both');
  });

  it('negates the amount when shifting backward', async () => {
    const onApply = vi.fn();
    render(<ShiftTimesDialog open onApply={onApply} />);

    await userEvent.click(screen.getByTestId('shift-direction-backward'));
    await userEvent.click(screen.getByTestId('shift-apply'));

    expect(onApply).toHaveBeenCalledWith(-1, 'all', 'both');
  });

  it('reports the chosen scope and field', async () => {
    const onApply = vi.fn();
    render(<ShiftTimesDialog open selectionCount={3} onApply={onApply} />);

    await userEvent.click(screen.getByTestId('shift-scope-selected'));
    await userEvent.click(screen.getByTestId('shift-field-end'));
    await userEvent.click(screen.getByTestId('shift-apply'));

    expect(onApply).toHaveBeenCalledWith(1, 'selected', 'end');
  });

  it('cannot target a selection that does not exist', () => {
    render(<ShiftTimesDialog open selectionCount={0} />);
    expect(screen.getByTestId('shift-scope-selected')).toBeDisabled();
  });

  it('counts the selection on the scope button', () => {
    render(<ShiftTimesDialog open selectionCount={7} />);
    expect(screen.getByTestId('shift-scope-selected')).toHaveTextContent('7');
  });

  it('refuses a time it cannot read', async () => {
    const onApply = vi.fn();
    render(<ShiftTimesDialog open onApply={onApply} />);

    await userEvent.clear(screen.getByTestId('shift-amount'));
    await userEvent.type(screen.getByTestId('shift-amount'), '조금만');

    expect(screen.getByTestId('shift-invalid')).toBeInTheDocument();
    expect(screen.getByTestId('shift-apply')).toBeDisabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('refuses a zero shift, which would do nothing', async () => {
    render(<ShiftTimesDialog open />);

    await userEvent.clear(screen.getByTestId('shift-amount'));
    await userEvent.type(screen.getByTestId('shift-amount'), '0:00:00.00');
    expect(screen.getByTestId('shift-apply')).toBeDisabled();
  });

  it('applies on enter from the amount field', async () => {
    const onApply = vi.fn();
    render(<ShiftTimesDialog open onApply={onApply} />);

    await userEvent.type(screen.getByTestId('shift-amount'), '{Enter}');
    expect(onApply).toHaveBeenCalled();
  });

  it('closes itself once applied', async () => {
    const onOpenChange = vi.fn();
    render(<ShiftTimesDialog open onOpenChange={onOpenChange} />);

    await userEvent.click(screen.getByTestId('shift-apply'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
