import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ShapeTools from '@/components/ShapeTools';

const KINDS = ['rectangle', 'circle', 'line', 'polyline', 'polygon', 'point'];

describe('ShapeTools', () => {
  it('offers a tool per geometry plus a select mode', () => {
    render(<ShapeTools />);
    for (const kind of KINDS) {
      expect(screen.getByTestId(`shape-tool-${kind}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('shape-tool-select')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('stands as a vertical toolbar beside the video', () => {
    render(<ShapeTools />);
    const bar = screen.getByTestId('shape-tools');
    expect(bar).toHaveAttribute('role', 'toolbar');
    expect(bar).toHaveAttribute('aria-orientation', 'vertical');
    // 폭이 고정이라 도구를 골라도 미리보기가 밀리지 않는다.
    expect(bar.className).toContain('w-10');
  });

  it('arms a tool and toggles it off when pressed twice', async () => {
    const onToolChange = vi.fn();
    const {rerender} = render(<ShapeTools onToolChange={onToolChange} />);

    await userEvent.click(screen.getByTestId('shape-tool-polygon'));
    expect(onToolChange).toHaveBeenCalledWith('polygon');

    rerender(<ShapeTools tool="polygon" onToolChange={onToolChange} />);
    await userEvent.click(screen.getByTestId('shape-tool-polygon'));
    expect(onToolChange).toHaveBeenLastCalledWith(null);
  });

  it('marks the armed tool and drops the select highlight', () => {
    render(<ShapeTools tool="circle" />);
    expect(screen.getByTestId('shape-tool-circle')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByTestId('shape-tool-select')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('returns to select mode from the pointer button', async () => {
    const onToolChange = vi.fn();
    render(<ShapeTools tool="line" onToolChange={onToolChange} />);

    await userEvent.click(screen.getByTestId('shape-tool-select'));
    expect(onToolChange).toHaveBeenCalledWith(null);
  });

  it('names each tool for screen readers and tooltips alike', async () => {
    render(<ShapeTools />);
    const rectangle = screen.getByTestId('shape-tool-rectangle');
    expect(rectangle).toHaveAccessibleName('Rectangle');

    await userEvent.hover(rectangle);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Rectangle');
  });

  it('locks every tool when read-only', () => {
    render(<ShapeTools readOnly />);
    expect(screen.getByTestId('shape-tool-select')).toBeDisabled();
    for (const kind of KINDS) {
      expect(screen.getByTestId(`shape-tool-${kind}`)).toBeDisabled();
    }
  });
});
