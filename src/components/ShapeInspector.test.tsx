import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {createShapeTrack, type ShapeTrack} from '@/lib/shapes';

import ShapeInspector from '@/components/ShapeInspector';

function box(overrides: Partial<ShapeTrack> = {}): ShapeTrack {
  return {
    ...createShapeTrack('rectangle', [], 0),
    name: 'rectangle',
    color: '#ff3b30',
    keyframes: [
      {
        time: 1,
        points: [
          {x: 0, y: 0},
          {x: 10, y: 10},
        ],
      },
      {
        time: 3,
        points: [
          {x: 5, y: 5},
          {x: 15, y: 15},
        ],
      },
    ],
    ...overrides,
  };
}

describe('ShapeInspector', () => {
  it('shows the shape kind, colour and width', () => {
    render(<ShapeInspector track={box()} />);
    expect(screen.getByTestId('shape-kind')).toHaveTextContent('Rectangle');
    expect(screen.getByTestId('shape-color')).toHaveValue('#ff3b30');
    expect(screen.getByTestId('shape-name')).toHaveValue('rectangle');
  });

  it('edits track properties', () => {
    const onChange = vi.fn();
    render(<ShapeInspector track={box()} onChange={onChange} />);
    fireEvent.change(screen.getByTestId('shape-color'), {target: {value: '#00ff00'}});
    expect(onChange).toHaveBeenLastCalledWith({color: '#00ff00'});
    fireEvent.change(screen.getByTestId('shape-width'), {target: {value: '6'}});
    expect(onChange).toHaveBeenLastCalledWith({strokeWidth: 6});
    fireEvent.change(screen.getByTestId('shape-opacity'), {target: {value: '2'}});
    expect(onChange).toHaveBeenLastCalledWith({opacity: 1});
  });

  it('lists every keyframe however many there are', () => {
    const keyframes = Array.from({length: 12}, (_, i) => ({
      time: i,
      points: [
        {x: i, y: i},
        {x: i + 10, y: i + 10},
      ],
    }));
    render(<ShapeInspector track={box({keyframes})} />);
    expect(screen.getAllByTestId('shape-keyframe-row')).toHaveLength(12);
  });

  it('seeks to a keyframe and marks the one under the playhead', async () => {
    const onSeek = vi.fn();
    render(<ShapeInspector track={box()} currentTime={3} onSeek={onSeek} />);
    const [first, second] = screen.getAllByTestId('shape-keyframe-row');
    expect(second).toHaveAttribute('data-current', 'true');
    expect(first).not.toHaveAttribute('data-current');

    await userEvent.click(within(first).getByText('0:00:01.00'));
    expect(onSeek).toHaveBeenCalledWith(1);
  });

  it('removes a keyframe by its own row', async () => {
    const onRemoveKeyframe = vi.fn();
    render(<ShapeInspector track={box()} onRemoveKeyframe={onRemoveKeyframe} />);
    await userEvent.click(screen.getAllByTestId('shape-remove-keyframe')[1]);
    expect(onRemoveKeyframe).toHaveBeenCalledWith(3);
  });

  it('keeps the last keyframe', () => {
    const track = box();
    render(<ShapeInspector track={{...track, keyframes: [track.keyframes[0]]}} />);
    expect(screen.getByTestId('shape-remove-keyframe')).toBeDisabled();
  });

  it('wires keyframe and delete actions', async () => {
    const onPutKeyframe = vi.fn();
    const onDelete = vi.fn();
    render(
      <ShapeInspector track={box()} onPutKeyframe={onPutKeyframe} onDelete={onDelete} />
    );
    await userEvent.click(screen.getByTestId('shape-put-keyframe'));
    expect(onPutKeyframe).toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('shape-delete-track'));
    expect(onDelete).toHaveBeenCalled();
  });

  it('folds the step under advanced', () => {
    render(<ShapeInspector track={box()} />);
    expect(screen.getByTestId('shape-advanced')).toContainElement(
      screen.getByTestId('shape-step')
    );
  });

  it('locks its controls when read-only', () => {
    render(<ShapeInspector track={box()} readOnly />);
    expect(screen.getByTestId('shape-color')).toBeDisabled();
    expect(screen.getByTestId('shape-put-keyframe')).toBeDisabled();
    expect(screen.getByTestId('shape-delete-track')).toBeDisabled();
  });
});
