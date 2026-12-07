import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import MultiInspector from '@/components/MultiInspector';

describe('MultiInspector', () => {
  it('says how many rows the edits apply to', () => {
    render(<MultiInspector count={3} />);
    expect(screen.getByTestId('multi-count')).toHaveTextContent('3 rows selected');
  });

  it('applies a layer to every row', async () => {
    const onBulkPatch = vi.fn();
    render(<MultiInspector count={2} onBulkPatch={onBulkPatch} />);
    await userEvent.clear(screen.getByTestId('multi-layer'));
    await userEvent.type(screen.getByTestId('multi-layer'), '2');
    await userEvent.click(screen.getByTestId('multi-layer-apply'));
    expect(onBulkPatch).toHaveBeenCalledWith({layer: 2});
  });

  it('shifts by signed seconds and waits for an amount', async () => {
    const onShift = vi.fn();
    render(<MultiInspector count={2} onShift={onShift} />);
    expect(screen.getByTestId('multi-shift-apply')).toBeDisabled();

    await userEvent.type(screen.getByTestId('multi-shift-seconds'), '-1.5');
    await userEvent.click(screen.getByTestId('multi-shift-apply'));
    expect(onShift).toHaveBeenCalledWith(-1.5, 'both');
  });

  it('offers the reverse when every row is already a comment', async () => {
    const onSetKind = vi.fn();
    render(<MultiInspector count={2} allCommented onSetKind={onSetKind} />);
    await userEvent.click(screen.getByTestId('multi-comment'));
    expect(onSetKind).toHaveBeenCalledWith('dialogue');
  });

  it('deletes the selection', async () => {
    const onDelete = vi.fn();
    render(<MultiInspector count={2} onDelete={onDelete} />);
    await userEvent.click(screen.getByTestId('multi-delete'));
    expect(onDelete).toHaveBeenCalled();
  });

  it('locks every control when read-only', () => {
    render(<MultiInspector count={2} readOnly />);
    expect(screen.getByTestId('multi-delete')).toBeDisabled();
    expect(screen.getByTestId('multi-layer')).toBeDisabled();
  });
});
