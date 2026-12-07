import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {ShapeTrack} from '@cvprun/subtitle/core';

import {
  baseName,
  closeSession,
  createSessionStore,
  markExported,
  openSubtitle,
  saveSubtitle,
  setVideo,
} from '~/store/session';

const EMPTY = () => '[Script Info]\n';
const TRACK = {id: 'shape_1', keyframes: []} as unknown as ShapeTrack;

let urls = 0;
beforeEach(() => {
  urls = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:video-${++urls}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('session store', () => {
  it('opens a subtitle without a video', () => {
    const store = createSessionStore();
    openSubtitle(store, {name: 'talk', ass: 'A', shapes: [TRACK]});
    expect(store.getState().session).toMatchObject({
      name: 'talk',
      video: null,
      ass: 'A',
      shapes: [TRACK],
      unexported: false,
    });
  });

  it('starts an empty subtitle named after a video dropped first', () => {
    const store = createSessionStore();
    setVideo(store, {file: new Blob(), name: 'clip.mp4'}, EMPTY);
    expect(store.getState().session).toMatchObject({
      name: 'clip',
      video: {url: 'blob:video-1', name: 'clip.mp4'},
      ass: '[Script Info]\n',
      shapes: [],
    });
  });

  it('swaps the video and releases the old address, keeping the subtitle', () => {
    const store = createSessionStore();
    openSubtitle(store, {name: 'talk', ass: 'A'});
    setVideo(store, {file: new Blob(), name: 'a.mp4'}, EMPTY);
    const key = store.getState().session?.key;

    setVideo(store, {file: new Blob(), name: 'b.webm'}, EMPTY);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:video-1');
    expect(store.getState().session).toMatchObject({
      key,
      name: 'talk',
      ass: 'A',
      video: {url: 'blob:video-2', name: 'b.webm'},
    });
  });

  it('keeps the video and gives a new key when another subtitle opens', () => {
    const store = createSessionStore();
    setVideo(store, {file: new Blob(), name: 'a.mp4'}, EMPTY);
    const first = store.getState().session;
    openSubtitle(store, {name: 'other', ass: 'B'});
    const second = store.getState().session;
    expect(second?.key).not.toBe(first?.key);
    expect(second?.video).toEqual(first?.video);
  });

  it('keeps a save in memory until it is exported', () => {
    const store = createSessionStore();
    openSubtitle(store, {name: 'talk', ass: 'A'});
    saveSubtitle(store, {ass: 'A2', shapes: [TRACK]});
    expect(store.getState().session).toMatchObject({
      ass: 'A2',
      shapes: [TRACK],
      unexported: true,
    });

    markExported(store);
    expect(store.getState().session?.unexported).toBe(false);
  });

  it('releases the video address when closed', () => {
    const store = createSessionStore();
    setVideo(store, {file: new Blob(), name: 'a.mp4'}, EMPTY);
    closeSession(store);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:video-1');
    expect(store.getState().session).toBeNull();
  });

  it('tells listeners about changes', () => {
    const store = createSessionStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    openSubtitle(store, {name: 'talk', ass: 'A'});
    unsubscribe();
    openSubtitle(store, {name: 'talk', ass: 'B'});
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('baseName', () => {
  it('drops the extension, and both parts of a sidecar', () => {
    expect(baseName('talk.ko.srt')).toBe('talk.ko');
    expect(baseName('talk.shapes.json')).toBe('talk');
    expect(baseName('.ass')).toBe('subtitle');
  });
});
