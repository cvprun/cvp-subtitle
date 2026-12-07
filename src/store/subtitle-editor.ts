import {temporal} from 'zundo';
import {create} from 'zustand';

import {isBakedCue, rebakeDocument, stripBakedCues} from '@/lib/bake';
import {
  createCue,
  parseAssDocument,
  serializeAssDocument,
  sortCues,
  type AssCue,
  type AssCueKind,
  type AssDocument,
  type AssStyle,
  type NewCueInput,
} from '@/lib/document';
import {
  moveKeyframe,
  putKeyframe,
  removeKeyframe,
  shiftTrack,
  type ShapeTrack,
} from '@/lib/shapes';
import {MIN_CUE_SECONDS} from '@/lib/timeline';

/** 시간 이동이 건드릴 끝. 시작만·끝만 밀면 길이가 바뀐다. */
export type ShiftTarget = 'both' | 'start' | 'end';

/** 일괄 편집이 다룰 수 있는 필드. 시간은 `shiftCues` 가 따로 맡는다. */
export interface BulkCuePatch {
  style?: string;
  name?: string;
  layer?: number;
}

/** 줄마다 값이 다른 패치. 같은 필드를 한 값으로 덮는 `bulkPatchCues` 와 다르다. */
export interface CuePatch {
  id: string;
  patch: Partial<Omit<AssCue, 'id'>>;
}

/** 앞/뒤 삽입으로 만드는 큐의 기본 길이(초). */
const INSERT_SPAN_SECONDS = 2;

/**
 * 자막 편집기 상태.
 *
 * 문서(`doc`)만 undo/redo 대상이고 선택·재생 위치 같은 화면 상태는 히스토리에서
 * 제외한다 — 되돌리기가 커서를 되돌리면 안 된다.
 */
export interface SubtitleEditorState {
  doc: AssDocument | null;
  /**
   * 도형 트랙(사이드카에 저장되는 소스). 문서의 베이킹 줄은 이 값에서 파생되므로,
   * 트랙이 바뀔 때마다 문서를 다시 굽는다.
   */
  shapeTracks: ShapeTrack[];
  /** 마지막으로 저장된 직렬화 결과. dirty 판정 기준. */
  savedText: string;
  /** 마지막으로 저장된 도형 트랙 스냅샷(JSON). 사이드카 dirty 판정 기준. */
  savedShapes: string;
  /** 그리드에서 고른 큐들. 일괄 작업의 대상이다. */
  selectedCueIds: string[];
  /**
   * 편집 박스가 다루는 한 줄(Aegisub 의 "활성 줄"). 여럿을 골라도 실제로 고치는
   * 것은 언제나 이 하나다.
   */
  activeCueId: string | null;
  /** Shift 범위 선택의 기준점. 범위를 다시 잡아도 여기서 자란다. */
  selectionAnchorId: string | null;
  selectedShapeId: string | null;

  load: (text: string, tracks?: ShapeTrack[]) => void;
  reset: () => void;

  addCue: (input: NewCueInput) => string;
  duplicateCue: (id: string) => string | null;
  /** 대상 큐의 앞/뒤에 같은 스타일의 빈 큐를 끼운다. */
  insertCueRelative: (id: string, where: 'before' | 'after') => string | null;
  removeCue: (id: string) => void;
  /** 여러 큐를 한 번에 지운다 — 문서 교체가 한 번이라 undo 도 한 스텝이다. */
  removeCues: (ids: string[]) => void;
  updateCue: (id: string, patch: Partial<Omit<AssCue, 'id'>>) => void;
  /** 대사 ↔ 주석 전환. 여러 줄을 한 스텝으로 바꾼다. */
  setCueKind: (ids: string[], kind: AssCueKind) => void;
  /** 여러 줄의 시간을 한꺼번에 민다. 0 아래로는 내려가지 않는다. */
  shiftCues: (ids: string[], deltaSeconds: number, target?: ShiftTarget) => void;
  /** 여러 줄의 같은 필드를 한꺼번에 바꾼다(스타일·화자·레이어). */
  bulkPatchCues: (ids: string[], patch: BulkCuePatch) => void;
  /** 줄마다 다른 값을 한 스텝으로 적용한다(찾아 바꾸기). */
  applyCuePatches: (patches: CuePatch[]) => void;

  /** 단일 선택으로 교체한다(단순 클릭). */
  selectCue: (id: string | null) => void;
  /** Ctrl 클릭 — 선택에 넣거나 뺀다. */
  toggleCueSelection: (id: string) => void;
  /** Shift 클릭 — 앵커부터 이 줄까지 범위로 고른다. */
  extendCueSelection: (id: string) => void;
  /** 찾기·일괄 작업이 선택을 통째로 지정할 때. */
  setCueSelection: (ids: string[], activeId?: string | null) => void;

  upsertStyle: (style: AssStyle, previousName?: string) => void;
  removeStyle: (name: string) => void;

  /** 원본 텍스트 탭에서 통째로 교체할 때. 파싱 실패는 호출자가 처리한다. */
  replaceDocument: (doc: AssDocument) => void;

  addShapeTrack: (track: ShapeTrack) => void;
  updateShapeTrack: (id: string, patch: Partial<Omit<ShapeTrack, 'id'>>) => void;
  removeShapeTrack: (id: string) => void;
  selectShape: (id: string | null) => void;
  /** 현재 시각의 정점을 키프레임으로 기록한다. */
  putShapeKeyframe: (
    id: string,
    timeSeconds: number,
    points: {x: number; y: number}[]
  ) => void;
  removeShapeKeyframe: (id: string, timeSeconds: number) => void;
  /** 키프레임 하나의 시각을 옮긴다(이웃을 넘지 못한다). 되돌리기 한 걸음이다. */
  moveShapeKeyframe: (id: string, fromSeconds: number, toSeconds: number) => void;
  /** 트랙의 모든 키프레임을 함께 옮긴다(0초 아래로 가지 못한다). 되돌리기 한 걸음이다. */
  shiftShapeTrack: (id: string, deltaSeconds: number) => void;

  markSaved: (text: string, shapes: string) => void;
}

function serializeOrEmpty(doc: AssDocument | null): string {
  return doc ? serializeAssDocument(doc) : '';
}

/**
 * 사람이 쓴 큐만, 화면에 보이는 순서로. 베이킹 줄은 도형 트랙의 산출물이라
 * 그리드에도 선택에도 나타나지 않는다.
 */
function selectableCues(doc: AssDocument | null): AssCue[] {
  return doc ? doc.cues.filter(cue => !isBakedCue(cue)) : [];
}

const EMPTY_SELECTION = {
  selectedCueIds: [] as string[],
  activeCueId: null,
  selectionAnchorId: null,
};

export const useSubtitleEditor = create<SubtitleEditorState>()(
  temporal(
    (set, get) => ({
      doc: null,
      shapeTracks: [],
      savedText: '',
      savedShapes: '[]',
      selectedCueIds: [],
      activeCueId: null,
      selectionAnchorId: null,
      selectedShapeId: null,

      load: (text, tracks = []) => {
        // 파일 안의 베이킹 줄은 사이드카에서 다시 구울 것이므로 걷어내고 시작한다.
        // 이렇게 해야 사이드카가 없어진 트랙의 잔재가 문서에 남지 않는다.
        const parsed = parseAssDocument(text);
        const doc = rebakeDocument(
          {...parsed, cues: stripBakedCues(parsed.cues)},
          tracks
        );
        set({
          doc,
          shapeTracks: tracks,
          savedText: serializeAssDocument(doc),
          savedShapes: JSON.stringify(tracks),
          ...EMPTY_SELECTION,
          selectedShapeId: null,
        });
        // 새 문서를 연 것은 되돌릴 대상이 아니다.
        useSubtitleEditor.temporal.getState().clear();
      },

      reset: () => {
        set({
          doc: null,
          shapeTracks: [],
          savedText: '',
          savedShapes: '[]',
          ...EMPTY_SELECTION,
          selectedShapeId: null,
        });
        useSubtitleEditor.temporal.getState().clear();
      },

      addCue: input => {
        const doc = get().doc;
        if (!doc) return '';
        const cue = createCue(doc, input);
        set({
          doc: {...doc, cues: sortCues([...doc.cues, cue])},
          selectedCueIds: [cue.id],
          activeCueId: cue.id,
          selectedShapeId: null,
          selectionAnchorId: cue.id,
        });
        return cue.id;
      },

      duplicateCue: id => {
        const doc = get().doc;
        const source = doc?.cues.find(cue => cue.id === id);
        if (!doc || !source) return null;
        const length = source.end - source.start;
        const copy = {
          ...createCue(doc, {
            start: source.end,
            end: source.end + (length || 1),
            style: source.style,
            text: source.text,
            kind: source.kind,
          }),
          layer: source.layer,
          name: source.name,
          marginL: source.marginL,
          marginR: source.marginR,
          marginV: source.marginV,
          effect: source.effect,
        };
        set({
          doc: {...doc, cues: sortCues([...doc.cues, copy])},
          selectedCueIds: [copy.id],
          activeCueId: copy.id,
          selectedShapeId: null,
          selectionAnchorId: copy.id,
        });
        return copy.id;
      },

      insertCueRelative: (id, where) => {
        const doc = get().doc;
        const target = doc?.cues.find(cue => cue.id === id);
        if (!doc || !target) return null;
        const start =
          where === 'before'
            ? Math.max(0, target.start - INSERT_SPAN_SECONDS)
            : target.end;
        const end =
          where === 'before' ? target.start : target.end + INSERT_SPAN_SECONDS;
        const cue = {
          ...createCue(doc, {
            start,
            // 앞이 0 에 붙어 자리가 없으면 길이 0 대신 최소 길이를 준다.
            end: Math.max(end, start + MIN_CUE_SECONDS),
            style: target.style,
            kind: target.kind,
          }),
          layer: target.layer,
          name: target.name,
          marginL: target.marginL,
          marginR: target.marginR,
          marginV: target.marginV,
        };
        set({
          doc: {...doc, cues: sortCues([...doc.cues, cue])},
          selectedCueIds: [cue.id],
          activeCueId: cue.id,
          selectedShapeId: null,
          selectionAnchorId: cue.id,
        });
        return cue.id;
      },

      removeCue: id => get().removeCues([id]),

      removeCues: ids => {
        const {doc, selectedCueIds, activeCueId} = get();
        if (!doc || ids.length === 0) return;
        const dropped = new Set(ids);
        const remaining = selectedCueIds.filter(cueId => !dropped.has(cueId));
        set({
          doc: {...doc, cues: doc.cues.filter(cue => !dropped.has(cue.id))},
          selectedCueIds: remaining,
          // 활성 줄이 사라지면 남은 선택의 마지막으로 넘긴다.
          activeCueId:
            activeCueId && dropped.has(activeCueId)
              ? (remaining[remaining.length - 1] ?? null)
              : activeCueId,
          selectionAnchorId: null,
        });
      },

      updateCue: (id, patch) => {
        const doc = get().doc;
        if (!doc) return;
        const cues = doc.cues.map(cue => (cue.id === id ? {...cue, ...patch} : cue));
        // 시간이 바뀌면 순서도 따라가야 파일과 목록이 같은 순서를 유지한다.
        const reorder = patch.start !== undefined || patch.end !== undefined;
        set({doc: {...doc, cues: reorder ? sortCues(cues) : cues}});
      },

      setCueKind: (ids, kind) => {
        const doc = get().doc;
        if (!doc || ids.length === 0) return;
        const target = new Set(ids);
        set({
          doc: {
            ...doc,
            cues: doc.cues.map(cue => (target.has(cue.id) ? {...cue, kind} : cue)),
          },
        });
      },

      shiftCues: (ids, deltaSeconds, target = 'both') => {
        const doc = get().doc;
        if (!doc || ids.length === 0 || deltaSeconds === 0) return;
        const targeted = new Set(ids);
        const cues = doc.cues.map(cue => {
          if (!targeted.has(cue.id)) return cue;
          const start =
            target === 'end' ? cue.start : Math.max(0, cue.start + deltaSeconds);
          const end =
            target === 'start' ? cue.end : Math.max(0, cue.end + deltaSeconds);
          // 0 에 부딪혀 시작이 끝을 넘어서면 길이 0 이 되지 않게 끝을 민다.
          return {...cue, start, end: Math.max(end, start + MIN_CUE_SECONDS)};
        });
        set({doc: {...doc, cues: sortCues(cues)}});
      },

      bulkPatchCues: (ids, patch) => {
        const doc = get().doc;
        if (!doc || ids.length === 0) return;
        const targeted = new Set(ids);
        // undefined 필드는 "그대로" 다 — 빈 화자로 덮어쓰려면 빈 문자열을 준다.
        const applied = Object.fromEntries(
          Object.entries(patch).filter(([, value]) => value !== undefined)
        );
        if (Object.keys(applied).length === 0) return;
        set({
          doc: {
            ...doc,
            cues: doc.cues.map(cue =>
              targeted.has(cue.id) ? {...cue, ...applied} : cue
            ),
          },
        });
      },

      applyCuePatches: patches => {
        const doc = get().doc;
        if (!doc || patches.length === 0) return;
        const byId = new Map(patches.map(item => [item.id, item.patch]));
        const cues = doc.cues.map(cue => {
          const patch = byId.get(cue.id);
          return patch ? {...cue, ...patch} : cue;
        });
        // 시간을 건드린 패치가 하나라도 있으면 순서를 다시 맞춘다.
        const reorder = patches.some(
          item => item.patch.start !== undefined || item.patch.end !== undefined
        );
        set({doc: {...doc, cues: reorder ? sortCues(cues) : cues}});
      },

      selectCue: id =>
        set({
          selectedCueIds: id ? [id] : [],
          activeCueId: id,
          selectionAnchorId: id,
          // 자막과 도형은 한 번에 하나만 고른다 — 속성 패널이 하나다.
          ...(id ? {selectedShapeId: null} : {}),
        }),

      toggleCueSelection: id => {
        const {selectedCueIds, activeCueId} = get();
        const selected = selectedCueIds.includes(id);
        const next = selected
          ? selectedCueIds.filter(cueId => cueId !== id)
          : [...selectedCueIds, id];
        set({
          selectedCueIds: next,
          activeCueId: selected
            ? activeCueId === id
              ? (next[next.length - 1] ?? null)
              : activeCueId
            : id,
          selectionAnchorId: id,
          selectedShapeId: null,
        });
      },

      extendCueSelection: id => {
        const {doc, selectionAnchorId} = get();
        const cues = selectableCues(doc);
        const to = cues.findIndex(cue => cue.id === id);
        if (to < 0) return;
        // 앵커가 사라졌으면(지웠거나 처음이면) 이번 줄 하나만 고른 것으로 본다.
        const from = cues.findIndex(cue => cue.id === selectionAnchorId);
        const lo = from < 0 ? to : Math.min(from, to);
        const hi = from < 0 ? to : Math.max(from, to);
        set({
          selectedCueIds: cues.slice(lo, hi + 1).map(cue => cue.id),
          activeCueId: id,
          selectionAnchorId: from < 0 ? id : selectionAnchorId,
          selectedShapeId: null,
        });
      },

      setCueSelection: (ids, activeId) =>
        set({
          selectedCueIds: ids,
          activeCueId:
            activeId !== undefined ? activeId : (ids[ids.length - 1] ?? null),
          selectionAnchorId: ids[0] ?? null,
          ...(ids.length > 0 ? {selectedShapeId: null} : {}),
        }),

      upsertStyle: (style, previousName) => {
        const doc = get().doc;
        if (!doc) return;
        const target = previousName ?? style.Name;
        const exists = doc.styles.some(item => item.Name === target);
        const styles = exists
          ? doc.styles.map(item => (item.Name === target ? style : item))
          : [...doc.styles, style];
        // 이름이 바뀌면 그 스타일을 쓰던 큐도 따라가야 고아가 되지 않는다.
        const cues =
          previousName && previousName !== style.Name
            ? doc.cues.map(cue =>
                cue.style === previousName ? {...cue, style: style.Name} : cue
              )
            : doc.cues;
        set({doc: {...doc, styles, cues}});
      },

      removeStyle: name => {
        const doc = get().doc;
        if (!doc || doc.styles.length <= 1) return;
        const styles = doc.styles.filter(style => style.Name !== name);
        const fallback = styles[0].Name;
        set({
          doc: {
            ...doc,
            styles,
            cues: doc.cues.map(cue =>
              cue.style === name ? {...cue, style: fallback} : cue
            ),
          },
        });
      },

      // 원본 탭이 문서를 통째로 교체하면 도형 트랙도 다시 구워 붙인다.
      replaceDocument: doc =>
        set({
          doc: rebakeDocument(
            {...doc, cues: stripBakedCues(doc.cues)},
            get().shapeTracks
          ),
          // 새 문서의 큐는 id 가 전부 새로 발급되므로 옛 선택은 가리킬 곳이 없다.
          ...EMPTY_SELECTION,
        }),

      addShapeTrack: track => {
        const {doc, shapeTracks} = get();
        const tracks = [...shapeTracks, track];
        set({
          shapeTracks: tracks,
          ...EMPTY_SELECTION,
          selectedShapeId: track.id,
          doc: doc ? rebakeDocument(doc, tracks) : doc,
        });
      },

      updateShapeTrack: (id, patch) => {
        const {doc, shapeTracks} = get();
        const tracks = shapeTracks.map(track =>
          track.id === id ? {...track, ...patch} : track
        );
        set({shapeTracks: tracks, doc: doc ? rebakeDocument(doc, tracks) : doc});
      },

      removeShapeTrack: id => {
        const {doc, shapeTracks, selectedShapeId} = get();
        const tracks = shapeTracks.filter(track => track.id !== id);
        set({
          shapeTracks: tracks,
          selectedShapeId: selectedShapeId === id ? null : selectedShapeId,
          doc: doc ? rebakeDocument(doc, tracks) : doc,
        });
      },

      selectShape: id =>
        set(id ? {...EMPTY_SELECTION, selectedShapeId: id} : {selectedShapeId: null}),

      putShapeKeyframe: (id, timeSeconds, points) => {
        const {doc, shapeTracks} = get();
        const tracks = shapeTracks.map(track =>
          track.id === id ? putKeyframe(track, timeSeconds, points) : track
        );
        set({shapeTracks: tracks, doc: doc ? rebakeDocument(doc, tracks) : doc});
      },

      removeShapeKeyframe: (id, timeSeconds) => {
        const {doc, shapeTracks} = get();
        const tracks = shapeTracks.map(track =>
          track.id === id ? removeKeyframe(track, timeSeconds) : track
        );
        set({shapeTracks: tracks, doc: doc ? rebakeDocument(doc, tracks) : doc});
      },

      moveShapeKeyframe: (id, fromSeconds, toSeconds) => {
        const {doc, shapeTracks} = get();
        const tracks = shapeTracks.map(track =>
          track.id === id ? moveKeyframe(track, fromSeconds, toSeconds) : track
        );
        if (tracks.every((track, index) => track === shapeTracks[index])) return;
        set({shapeTracks: tracks, doc: doc ? rebakeDocument(doc, tracks) : doc});
      },

      shiftShapeTrack: (id, deltaSeconds) => {
        const {doc, shapeTracks} = get();
        const tracks = shapeTracks.map(track =>
          track.id === id ? shiftTrack(track, deltaSeconds) : track
        );
        if (tracks.every((track, index) => track === shapeTracks[index])) return;
        set({shapeTracks: tracks, doc: doc ? rebakeDocument(doc, tracks) : doc});
      },

      markSaved: (text, shapes) => set({savedText: text, savedShapes: shapes}),
    }),
    {
      // 문서와 도형 트랙만 히스토리에 담는다.
      partialize: state => ({doc: state.doc, shapeTracks: state.shapeTracks}),
      limit: 100,
      equality: (a, b) => a.doc === b.doc && a.shapeTracks === b.shapeTracks,
    }
  )
);

/** 현재 문서를 ASS 문자열로. 문서가 없으면 빈 문자열. */
export function currentAssText(state: SubtitleEditorState): string {
  return serializeOrEmpty(state.doc);
}

/** 도형 트랙의 현재 스냅샷(사이드카 저장·dirty 비교용). */
export function currentShapesText(state: SubtitleEditorState): string {
  return JSON.stringify(state.shapeTracks);
}

/** 편집 박스가 다루는 큐. 선택이 없으면 null. */
export function activeCue(state: SubtitleEditorState): AssCue | null {
  if (!state.doc || !state.activeCueId) return null;
  return state.doc.cues.find(cue => cue.id === state.activeCueId) ?? null;
}

/** 사람이 쓴 큐만, 그리드에 보이는 순서로. */
export function authoredCues(state: SubtitleEditorState): AssCue[] {
  return selectableCues(state.doc);
}

/** 저장 이후 바뀐 것이 있는지. 본문과 사이드카 중 하나라도 바뀌면 dirty. */
export function isDirty(state: SubtitleEditorState): boolean {
  if (state.doc === null) return false;
  return (
    currentAssText(state) !== state.savedText ||
    currentShapesText(state) !== state.savedShapes
  );
}
