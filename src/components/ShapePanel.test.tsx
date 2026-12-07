import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {createShapeTrack, type ShapeTrack} from '@/lib/shapes';

import ShapePanel from '@/components/ShapePanel';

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

describe('ShapePanel', () => {
  it('shows the drawing hint only while a tool is armed', () => {
    const {rerender} = render(<ShapePanel tracks={[]} />);
    expect(screen.queryByTestId('shape-hint')).not.toBeInTheDocument();

    rerender(<ShapePanel tracks={[]} tool="polyline" />);
    expect(screen.getByTestId('shape-hint')).toBeInTheDocument();
  });

  it('lists tracks and reports the empty case', () => {
    const {rerender} = render(<ShapePanel tracks={[]} />);
    expect(screen.getByTestId('shape-empty')).toBeInTheDocument();

    rerender(<ShapePanel tracks={[box()]} />);
    expect(screen.getByTestId('shape-track')).toBeInTheDocument();
  });

  it('shows the property form only for the selected track', () => {
    const track = box();
    const {rerender} = render(<ShapePanel tracks={[track]} />);
    expect(screen.queryByTestId('shape-color')).not.toBeInTheDocument();

    rerender(<ShapePanel tracks={[track]} selectedId={track.id} />);
    expect(screen.getByTestId('shape-color')).toHaveValue('#ff3b30');
  });

  it('edits track properties', async () => {
    const track = box();
    const onTrackChange = vi.fn();
    render(
      <ShapePanel
        tracks={[track]}
        selectedId={track.id}
        onTrackChange={onTrackChange}
      />
    );

    fireEvent.change(screen.getByTestId('shape-color'), {target: {value: '#00ff00'}});
    expect(onTrackChange).toHaveBeenCalledWith(track.id, {color: '#00ff00'});

    fireEvent.change(screen.getByTestId('shape-step'), {target: {value: '250'}});
    expect(onTrackChange).toHaveBeenCalledWith(track.id, {stepMs: 250});
  });

  it('lists keyframes and seeks to one', async () => {
    const track = box();
    const onSeek = vi.fn();
    render(<ShapePanel tracks={[track]} selectedId={track.id} onSeek={onSeek} />);

    const keys = screen.getAllByTestId('shape-keyframe');
    expect(keys).toHaveLength(2);
    await userEvent.click(keys[1]);
    expect(onSeek).toHaveBeenCalledWith(3);
  });

  it('marks the keyframe under the playhead', () => {
    const track = box();
    render(<ShapePanel tracks={[track]} selectedId={track.id} currentTime={3} />);
    const keys = screen.getAllByTestId('shape-keyframe');
    expect(keys[1]).toHaveAttribute('data-current');
    expect(keys[0]).not.toHaveAttribute('data-current');
  });

  it('only enables keyframe removal when one sits at the playhead', () => {
    const track = box();
    const {rerender} = render(
      <ShapePanel tracks={[track]} selectedId={track.id} currentTime={2} />
    );
    expect(screen.getByTestId('shape-remove-keyframe')).toBeDisabled();

    rerender(<ShapePanel tracks={[track]} selectedId={track.id} currentTime={1} />);
    expect(screen.getByTestId('shape-remove-keyframe')).toBeEnabled();
  });

  it('wires keyframe and delete actions', async () => {
    const track = box();
    const onPutKeyframe = vi.fn();
    const onDeleteTrack = vi.fn();
    render(
      <ShapePanel
        tracks={[track]}
        selectedId={track.id}
        onPutKeyframe={onPutKeyframe}
        onDeleteTrack={onDeleteTrack}
      />
    );

    await userEvent.click(screen.getByTestId('shape-put-keyframe'));
    expect(onPutKeyframe).toHaveBeenCalledWith(track.id);

    await userEvent.click(screen.getByTestId('shape-delete-track'));
    expect(onDeleteTrack).toHaveBeenCalledWith(track.id);
  });
});

describe('ShapePanel layout', () => {
  it('draws no tool buttons — those live beside the video now', () => {
    render(<ShapePanel tracks={[box()]} />);
    expect(screen.queryByTestId('shape-tool-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('shape-tool-rectangle')).not.toBeInTheDocument();
  });

  it('locks its controls when read-only', () => {
    const track = box();
    render(<ShapePanel tracks={[track]} selectedId={track.id} readOnly />);
    expect(screen.getByTestId('shape-color')).toBeDisabled();
    expect(screen.getByTestId('shape-put-keyframe')).toBeDisabled();
    expect(screen.getByTestId('shape-delete-track')).toBeDisabled();
  });
});
