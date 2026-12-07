import {useSyncExternalStore} from 'react';

import type {ShapeTrack} from '@cvprun/subtitle/core';

/** 열어 둔 동영상. 주소는 object URL 이다(놓은 파일) — 바꾸거나 지울 때 해제한다. */
export interface SessionVideo {
  url: string;
  name: string;
}

/** 지금 편집하는 자막 하나와 동영상 하나(docs/guides/demo-app.md). */
export interface Session {
  /** 자막을 새로 열 때마다 바뀐다. 편집기의 `documentKey` 다. */
  key: string;
  /** 내보낼 파일의 이름(확장자 없음). */
  name: string;
  video: SessionVideo | null;
  /** 마지막으로 저장한 자막(ASS 전문). 편집기의 처음 값이다. */
  ass: string;
  shapes: ShapeTrack[];
  /** 저장했지만 아직 내보내지 않은 변경이 있다. 편집기 안의 저장하지 않은 변경은 편집기가 따로 알린다. */
  unexported: boolean;
}

export interface SessionState {
  session: Session | null;
}

export interface SessionStore {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  setState(next: SessionState): void;
}

export function createSessionStore(
  initial: SessionState = {session: null}
): SessionStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setState(next) {
      state = next;
      for (const listener of listeners) listener();
    },
  };
}

/** 앱 전체가 쓰는 스토어. 시험은 `createSessionStore` 로 따로 만든다. */
export const sessionStore = createSessionStore();

export function useSession(store: SessionStore = sessionStore): Session | null {
  return useSyncExternalStore(store.subscribe, () => store.getState().session);
}

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `doc-${keyCounter}`;
}

/** 자막을 연다. 동영상은 그대로 둔다. 되돌리기 기록은 편집기가 새 키를 보고 비운다. */
export function openSubtitle(
  store: SessionStore,
  subtitle: {name: string; ass: string; shapes?: ShapeTrack[]}
) {
  const current = store.getState().session;
  store.setState({
    session: {
      key: nextKey(),
      name: subtitle.name,
      video: current?.video ?? null,
      ass: subtitle.ass,
      shapes: subtitle.shapes ?? [],
      unexported: false,
    },
  });
}

/**
 * 동영상을 넣거나 바꾼다. 앞 동영상의 주소는 해제한다. 자막이 아직 없으면 `emptyAss` 로 새 자막을 연다(이름은
 * 동영상의 이름).
 */
export function setVideo(
  store: SessionStore,
  video: {file: Blob; name: string},
  emptyAss: () => string
) {
  const current = store.getState().session;
  if (current?.video) URL.revokeObjectURL(current.video.url);
  const next: SessionVideo = {url: URL.createObjectURL(video.file), name: video.name};
  store.setState({
    session: current
      ? {...current, video: next}
      : {
          key: nextKey(),
          name: baseName(video.name),
          video: next,
          ass: emptyAss(),
          shapes: [],
          unexported: false,
        },
  });
}

/** 편집기의 저장. 메모리에 두고 "내보내지 않음" 으로 표시한다. */
export function saveSubtitle(
  store: SessionStore,
  saved: {ass: string; shapes: ShapeTrack[]}
) {
  const current = store.getState().session;
  if (!current) return;
  store.setState({
    session: {...current, ass: saved.ass, shapes: saved.shapes, unexported: true},
  });
}

/** 내보낸 뒤. */
export function markExported(store: SessionStore) {
  const current = store.getState().session;
  if (!current || !current.unexported) return;
  store.setState({session: {...current, unexported: false}});
}

/** 모두 닫는다. 동영상의 주소를 해제한다. */
export function closeSession(store: SessionStore) {
  const current = store.getState().session;
  if (current?.video) URL.revokeObjectURL(current.video.url);
  store.setState({session: null});
}

/** 파일 이름에서 마지막 확장자를 뗀다(`.shapes.json` 은 둘 다 뗀다). */
export function baseName(fileName: string): string {
  const name = fileName.replace(/\.shapes\.json$/i, '').replace(/\.[^.]+$/, '');
  return name || 'subtitle';
}
