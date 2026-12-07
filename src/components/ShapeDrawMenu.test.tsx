import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ShapeDrawMenu from '@/components/ShapeDrawMenu';

describe('ShapeDrawMenu', () => {
  it('offers every geometry from one menu', async () => {
    const onToolChange = vi.fn();
    render(<ShapeDrawMenu onToolChange={onToolChange} />);
    expect(screen.getByTestId('shape-draw-menu')).toHaveTextContent('Draw shape');

    await userEvent.click(screen.getByTestId('shape-draw-menu'));
    for (const kind of [
      'rectangle',
      'circle',
      'line',
      'polyline',
      'polygon',
      'point',
    ]) {
      expect(screen.getByTestId(`shape-tool-${kind}`)).toBeInTheDocument();
    }
    await userEvent.click(screen.getByTestId('shape-tool-circle'));
    expect(onToolChange).toHaveBeenCalledWith('circle');
  });

  it('shows the armed tool and stops on a second press', async () => {
    const onToolChange = vi.fn();
    render(<ShapeDrawMenu tool="rectangle" onToolChange={onToolChange} />);
    const button = screen.getByTestId('shape-draw-menu');
    expect(button).toHaveTextContent('Rectangle');
    expect(button).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(button);
    expect(onToolChange).toHaveBeenCalledWith(null);
  });

  it('stops drawing on Escape', () => {
    const onToolChange = vi.fn();
    render(<ShapeDrawMenu tool="polygon" onToolChange={onToolChange} />);
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(onToolChange).toHaveBeenCalledWith(null);
  });

  it('ignores Escape while idle', () => {
    const onToolChange = vi.fn();
    render(<ShapeDrawMenu onToolChange={onToolChange} />);
    fireEvent.keyDown(window, {key: 'Escape'});
    expect(onToolChange).not.toHaveBeenCalled();
  });

  it('locks the menu when read-only', () => {
    render(<ShapeDrawMenu readOnly />);
    expect(screen.getByTestId('shape-draw-menu')).toBeDisabled();
  });
});
