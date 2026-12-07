import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import PreviewPlayer from '@/components/PreviewPlayer';

// 실제 오버레이는 jassub(워커 · wasm)를 끌어온다. 받은 글자와 요소만 드러낸다.
vi.mock('@/components/SubtitleOverlay', () => ({
  default: ({
    video,
    assText,
    fallbackFontUrl,
  }: {
    video: HTMLVideoElement | null;
    assText?: string;
    fallbackFontUrl?: string;
  }) => (
    <div
      data-testid="overlay"
      data-track={assText}
      data-font={fallbackFontUrl}
      data-attached={video ? 'yes' : 'no'}
    />
  ),
}));

const VIDEO = {src: 'blob:clip'};

describe('PreviewPlayer', () => {
  it('plays the video under its own bar by default', () => {
    render(
      <PreviewPlayer
        video={{src: 'https://cdn.test/a.mp4', crossOrigin: 'anonymous'}}
      />
    );
    const video = screen.getByTestId('preview-video');
    expect(video).toHaveAttribute('src', 'https://cdn.test/a.mp4');
    expect(video).not.toHaveAttribute('controls');
    expect(video).toHaveAttribute('crossorigin', 'anonymous');
    expect(screen.getByTestId('player-bar')).toBeInTheDocument();
    // 단독 플레이어는 자막 목록을 모르니 앞 · 뒤 자막 단추가 없다.
    expect(screen.queryByTestId('player-next-cue')).toBeNull();
  });

  it('uses the browser controls or none when asked', () => {
    const {rerender} = render(<PreviewPlayer video={VIDEO} controls="native" />);
    expect(screen.getByTestId('preview-video')).toHaveAttribute('controls');
    expect(screen.queryByTestId('player-bar')).toBeNull();

    rerender(<PreviewPlayer video={VIDEO} controls="none" />);
    expect(screen.getByTestId('preview-video')).not.toHaveAttribute('controls');
    expect(screen.queryByTestId('player-bar')).toBeNull();
  });

  it('plays and pauses when the picture is clicked, except with native controls', () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const {rerender} = render(<PreviewPlayer video={VIDEO} />);
    fireEvent.click(screen.getByTestId('preview-video'));
    expect(play).toHaveBeenCalledTimes(1);

    rerender(<PreviewPlayer video={VIDEO} controls="native" />);
    fireEvent.click(screen.getByTestId('preview-video'));
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore();
  });

  it('tells the host about the video element and lets it go on unmount', () => {
    const onVideoElement = vi.fn();
    const view = render(
      <PreviewPlayer video={VIDEO} onVideoElement={onVideoElement} />
    );
    expect(onVideoElement).toHaveBeenLastCalledWith(
      screen.getByTestId('preview-video')
    );

    view.unmount();
    expect(onVideoElement).toHaveBeenLastCalledWith(null);
  });

  it('hands the subtitle text and the font to the overlay on the same video', () => {
    render(
      <PreviewPlayer
        video={VIDEO}
        assText="[Script Info]"
        fallbackFontUrl="/kr.woff2"
      />
    );
    const overlay = screen.getByTestId('overlay');
    expect(overlay).toHaveAttribute('data-track', '[Script Info]');
    expect(overlay).toHaveAttribute('data-font', '/kr.woff2');
    expect(overlay).toHaveAttribute('data-attached', 'yes');
  });

  it('explains a video the browser cannot play and forgets it for a new address', () => {
    const view = render(<PreviewPlayer video={VIDEO} />);
    expect(screen.queryByTestId('preview-unsupported')).toBeNull();

    fireEvent.error(screen.getByTestId('preview-video'));
    expect(screen.getByTestId('preview-unsupported')).toHaveTextContent(
      '이 브라우저에서는 재생할 수 없습니다.'
    );

    view.rerender(<PreviewPlayer video={{src: 'blob:other'}} />);
    expect(screen.queryByTestId('preview-unsupported')).toBeNull();
  });

  it('plays, pauses and seeks from the keyboard', () => {
    render(<PreviewPlayer video={VIDEO} />);
    const video = screen.getByTestId('preview-video') as HTMLVideoElement;
    const play = vi.spyOn(video, 'play');
    let paused = true;
    Object.defineProperty(video, 'paused', {get: () => paused});

    fireEvent.keyDown(video, {key: ' '});
    expect(play).toHaveBeenCalledTimes(1);

    paused = false;
    const pause = vi.spyOn(video, 'pause');
    fireEvent.keyDown(video, {key: 'k'});
    expect(pause).toHaveBeenCalledTimes(1);

    video.currentTime = 3;
    fireEvent.keyDown(video, {key: 'ArrowRight'});
    expect(video.currentTime).toBe(8);
    fireEvent.keyDown(video, {key: 'ArrowLeft'});
    fireEvent.keyDown(video, {key: 'ArrowLeft'});
    expect(video.currentTime).toBe(0);
  });

  it('leaves modified keys to the browser and the host', () => {
    render(<PreviewPlayer video={VIDEO} />);
    const video = screen.getByTestId('preview-video');
    expect(fireEvent.keyDown(video, {key: 'ArrowRight', ctrlKey: true})).toBe(true);
  });
});
