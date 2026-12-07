import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import PlayerBar from '@/components/PlayerBar';

/** 재생 상태를 바꿀 수 있는 `<video>`. jsdom 은 재생하지 않으므로 `paused` 를 손으로 고친다. */
function makeVideo({duration = 10} = {}) {
  const video = document.createElement('video');
  let paused = true;
  Object.defineProperty(video, 'paused', {get: () => paused, configurable: true});
  Object.defineProperty(video, 'duration', {get: () => duration, configurable: true});
  const setPaused = (next: boolean) => {
    paused = next;
    act(() => {
      video.dispatchEvent(new Event(next ? 'pause' : 'play'));
    });
  };
  return {video, setPaused};
}

function setFullscreenEnabled(enabled: boolean | undefined) {
  Object.defineProperty(document, 'fullscreenEnabled', {
    configurable: true,
    get: () => enabled,
  });
}

afterEach(() => {
  setFullscreenEnabled(undefined);
});

describe('PlayerBar', () => {
  it('keeps to the playhead and turns off playback controls without a video', async () => {
    const onSeek = vi.fn();
    render(
      <PlayerBar
        video={null}
        currentTime={2}
        duration={10}
        onSeek={onSeek}
        onPreviousCue={() => {}}
        onNextCue={() => {}}
      />
    );
    expect(screen.getByTestId('player-time')).toHaveTextContent(
      '0:00:02.00 / 0:00:10.00'
    );
    expect(screen.getByTestId('player-play')).toBeDisabled();
    expect(screen.getByTestId('player-rate')).toBeDisabled();
    expect(screen.getByTestId('player-mute')).toBeDisabled();
    expect(screen.getByTestId('player-volume')).toBeDisabled();
    expect(screen.getByTestId('player-previous-cue')).toBeEnabled();

    // 영상이 없으면 1/30초씩 옮긴다.
    await userEvent.click(screen.getByTestId('player-frame-forward'));
    expect(onSeek.mock.calls[0][0]).toBeCloseTo(2 + 1 / 30, 5);
  });

  it('draws the cue buttons only when it can move between cues', () => {
    render(<PlayerBar video={null} />);
    expect(screen.queryByTestId('player-previous-cue')).toBeNull();
    expect(screen.queryByTestId('player-next-cue')).toBeNull();
  });

  it('plays, pauses and follows the video state', async () => {
    const {video, setPaused} = makeVideo();
    const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(video, 'pause');
    render(<PlayerBar video={video} />);

    const button = screen.getByTestId('player-play');
    expect(button).toHaveAttribute('data-state', 'paused');
    await userEvent.click(button);
    expect(play).toHaveBeenCalled();

    setPaused(false);
    expect(button).toHaveAttribute('data-state', 'playing');
    await userEvent.click(button);
    expect(pause).toHaveBeenCalled();
  });

  it('steps one frame from the video time and pauses', async () => {
    const {video} = makeVideo();
    const pause = vi.spyOn(video, 'pause');
    video.currentTime = 1;
    render(<PlayerBar video={video} />);

    await userEvent.click(screen.getByTestId('player-frame-forward'));
    expect(pause).toHaveBeenCalled();
    expect(video.currentTime).toBeCloseTo(1 + 1 / 30, 5);
    await userEvent.click(screen.getByTestId('player-frame-back'));
    expect(video.currentTime).toBeCloseTo(1, 5);
  });

  it('shows the video time and length', () => {
    const {video} = makeVideo({duration: 65});
    video.currentTime = 3.5;
    render(<PlayerBar video={video} currentTime={9} />);
    act(() => {
      video.dispatchEvent(new Event('timeupdate'));
    });
    expect(screen.getByTestId('player-time')).toHaveTextContent(
      '0:00:03.50 / 0:01:05.00'
    );
  });

  it('changes the speed, the volume and mute', async () => {
    const {video} = makeVideo();
    render(<PlayerBar video={video} />);

    await userEvent.click(screen.getByTestId('player-rate'));
    await userEvent.click(await screen.findByTestId('player-rate-1.5'));
    expect(video.playbackRate).toBe(1.5);
    act(() => {
      video.dispatchEvent(new Event('ratechange'));
    });
    expect(screen.getByTestId('player-rate')).toHaveTextContent('1.5×');

    fireEvent.change(screen.getByTestId('player-volume'), {target: {value: '0.4'}});
    expect(video.volume).toBe(0.4);
    expect(video.muted).toBe(false);

    await userEvent.click(screen.getByTestId('player-mute'));
    expect(video.muted).toBe(true);
    act(() => {
      video.dispatchEvent(new Event('volumechange'));
    });
    expect(screen.getByTestId('player-volume')).toHaveValue('0');
    expect(screen.getByTestId('player-mute')).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers full screen only where the browser has it', async () => {
    const {video} = makeVideo();
    const target = document.createElement('div');
    const request = vi.fn().mockResolvedValue(undefined);
    target.requestFullscreen = request;

    const {rerender} = render(<PlayerBar video={video} fullscreenTarget={target} />);
    expect(screen.queryByTestId('player-fullscreen')).toBeNull();

    setFullscreenEnabled(true);
    rerender(<PlayerBar video={video} fullscreenTarget={target} />);
    await userEvent.click(screen.getByTestId('player-fullscreen'));
    expect(request).toHaveBeenCalled();
  });
});
