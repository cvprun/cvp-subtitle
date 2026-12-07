import {render, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import SubtitleOverlay from '@/components/SubtitleOverlay';

interface JassubOptions {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  subContent: string;
  availableFonts?: Record<string, Uint8Array>;
  defaultFont?: string;
  queryFonts: false | 'local' | 'localandremote';
}

const constructed = vi.hoisted(() => [] as JassubOptions[]);
const setTrackCalls = vi.hoisted(() => [] as string[]);
const destroyCalls = vi.hoisted(() => ({count: 0}));
const ctorBehavior = vi.hoisted(() => ({throws: false}));

vi.mock('jassub', () => ({
  default: class FakeJassub {
    ready = Promise.resolve();
    renderer = {
      setTrack: (content: string) => {
        setTrackCalls.push(content);
      },
    };
    constructor(opts: JassubOptions) {
      if (ctorBehavior.throws) {
        throw new Error('wasm unavailable');
      }
      constructed.push(opts);
    }
    async destroy() {
      destroyCalls.count += 1;
    }
  },
}));

const FONT_URL = '/fonts/kr.woff2';

const ASS = '[Script Info]\nScriptType: v4.00+\n';

// 카운터는 beforeEach 에서 비운다. 파일 afterEach 는 setup.ts 의 RTL cleanup()
// 보다 먼저 돌기 때문에(vitest 는 afterEach 를 역순 실행) afterEach 에서 비우면
// 뒤이은 언마운트분이 다음 테스트로 새어 나간다.
beforeEach(() => {
  constructed.length = 0;
  setTrackCalls.length = 0;
  destroyCalls.count = 0;
  ctorBehavior.throws = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(new Uint8Array([1, 2, 3])))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SubtitleOverlay', () => {
  it('tells the caller which canvas it draws on, and takes it back on unmount', async () => {
    const onCanvas = vi.fn();
    const video = document.createElement('video');
    const {unmount} = render(
      <SubtitleOverlay video={video} assText={ASS} onCanvas={onCanvas} />
    );
    await waitFor(() => expect(constructed).toHaveLength(1));
    expect(onCanvas).toHaveBeenCalledWith(constructed[0].canvas);
    unmount();
    expect(onCanvas).toHaveBeenLastCalledWith(null);
  });

  it('starts the renderer against the given video with the fallback font', async () => {
    const video = document.createElement('video');
    render(<SubtitleOverlay video={video} assText={ASS} fallbackFontUrl={FONT_URL} />);

    await waitFor(() => expect(constructed).toHaveLength(1));
    const opts = constructed[0];
    expect(opts.video).toBe(video);
    expect(opts.subContent).toBe(ASS);
    expect(opts.defaultFont).toBe('cvp subtitle kr');
    expect(Object.keys(opts.availableFonts ?? {})).toEqual(['cvp subtitle kr']);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(FONT_URL);
    // Local font access prompts for permission, so it stays off.
    expect(opts.queryFonts).toBe(false);
  });

  it('keeps the renderer default font without a fallback font URL', async () => {
    const video = document.createElement('video');
    render(<SubtitleOverlay video={video} assText={ASS} />);

    await waitFor(() => expect(constructed).toHaveLength(1));
    const opts = constructed[0];
    expect(opts).not.toHaveProperty('availableFonts');
    expect(opts).not.toHaveProperty('defaultFont');
    expect(opts.queryFonts).toBe(false);
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it('reports a fallback font that cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('missing', {status: 404}))
    );
    const onError = vi.fn();
    render(
      <SubtitleOverlay
        video={document.createElement('video')}
        assText={ASS}
        fallbackFontUrl="/fonts/missing.woff2"
        onError={onError}
      />
    );
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(constructed).toHaveLength(0);
  });

  it('does nothing without a video element or track text', async () => {
    const {rerender} = render(<SubtitleOverlay video={null} assText={ASS} />);
    rerender(<SubtitleOverlay video={document.createElement('video')} />);
    await Promise.resolve();
    expect(constructed).toHaveLength(0);
  });

  it('starts the renderer when the track text arrives after the video', async () => {
    const video = document.createElement('video');
    const {rerender} = render(<SubtitleOverlay video={video} assText="" />);
    await Promise.resolve();
    expect(constructed).toHaveLength(0);

    // 편집기의 미리보기 글자는 디바운스되어 비디오보다 늦게 온다.
    rerender(<SubtitleOverlay video={video} assText={ASS} />);
    await waitFor(() => expect(constructed).toHaveLength(1));
    expect(constructed[0].subContent).toBe(ASS);
  });

  it('swaps the track through the worker handle instead of rebuilding', async () => {
    const video = document.createElement('video');
    const {rerender} = render(<SubtitleOverlay video={video} assText={ASS} />);
    await waitFor(() => expect(constructed).toHaveLength(1));

    rerender(<SubtitleOverlay video={video} assText={`${ASS}; edited`} />);
    await waitFor(() => expect(setTrackCalls).toContain(`${ASS}; edited`));
    // Rebuilding would re-instantiate the WASM worker on every keystroke.
    expect(constructed).toHaveLength(1);
  });

  it('destroys the renderer on unmount', async () => {
    const video = document.createElement('video');
    const {unmount} = render(<SubtitleOverlay video={video} assText={ASS} />);
    await waitFor(() => expect(constructed).toHaveLength(1));

    unmount();
    await waitFor(() => expect(destroyCalls.count).toBe(1));
  });

  it('reports a renderer failure instead of throwing', async () => {
    ctorBehavior.throws = true;
    const onError = vi.fn();
    render(
      <SubtitleOverlay
        video={document.createElement('video')}
        assText={ASS}
        onError={onError}
      />
    );
    await waitFor(() => expect(onError).toHaveBeenCalled());
  });

  it('fetches the fallback font once across renderer restarts', async () => {
    // 폰트 캐시는 모듈 레벨이라 이전 테스트에서 이미 채워져 있다. 이 단언만은
    // 모듈을 새로 받아 캐시가 빈 상태에서 시작해야 의미가 있다.
    vi.resetModules();
    const {default: Fresh} = await import('@/components/SubtitleOverlay');

    const {rerender} = render(
      <Fresh
        video={document.createElement('video')}
        assText={ASS}
        fallbackFontUrl={FONT_URL}
      />
    );
    await waitFor(() => expect(constructed).toHaveLength(1));

    rerender(
      <Fresh
        video={document.createElement('video')}
        assText={ASS}
        fallbackFontUrl={FONT_URL}
      />
    );
    await waitFor(() => expect(constructed).toHaveLength(2));

    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });
});
