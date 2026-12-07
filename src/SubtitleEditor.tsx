import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  Command as CommandIcon,
  MessageSquarePlus,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  Search,
  Undo2,
} from 'lucide-react';

import CommandPalette from '@/components/CommandPalette';
import CueAnchors from '@/components/CueAnchors';
import CueInspector from '@/components/CueInspector';
import CueList from '@/components/CueList';
import Inspector, {InspectorEmpty} from '@/components/Inspector';
import MultiInspector from '@/components/MultiInspector';
import PreviewPlayer, {type SubtitleEditorVideo} from '@/components/PreviewPlayer';
import RawTextEditor from '@/components/RawTextEditor';
import FindBar, {type FindMode} from '@/components/FindBar';
import ShapeCanvas from '@/components/ShapeCanvas';
import PlayerBar from '@/components/PlayerBar';
import ShapeDrawMenu from '@/components/ShapeDrawMenu';
import ShortcutsDialog, {type ShortcutSection} from '@/components/ShortcutsDialog';
import ToolsMenu from '@/components/ToolsMenu';
import {
  findCommandForKey,
  formatShortcut,
  isTypingTarget,
  type EditorCommand,
  type SubtitleEditorCommand,
} from '@/commands';
import ShapeInspector from '@/components/ShapeInspector';
import ShiftTimesDialog from '@/components/ShiftTimesDialog';
import StyleEditor from '@/components/StyleEditor';
import SubtitleTimeline from '@/components/SubtitleTimeline';
import {seekVideo, stepVideoFrame, togglePlayback} from '@/components/video-actions';
import VideoStage from '@/components/VideoStage';
import type {ColorScheme} from '@/hooks/useColorScheme';
import {useFrameDuration} from '@/hooks/useFrameDuration';
import {useSubtitleI18n} from '@/i18n/useSubtitleI18n';
import {isBakedCue} from '@/lib/bake';
import {playResolution} from '@/lib/document';
import {cuesAt} from '@/lib/anchor';
import {errorMessage} from '@/lib/errors';
import {DEFAULT_FRAME_SECONDS, nextCue, previousCue, stepFrame} from '@/lib/player';
import {
  findMatches,
  isSearchError,
  nextMatch,
  replaceAll,
  type SearchOptions,
} from '@/lib/search';
import {
  createShapeTrack,
  keyframeShapeAt,
  type ShapeKind,
  type ShapeTrack,
} from '@/lib/shapes';
import {DEFAULT_ASPECT, videoAspect} from '@/lib/stage';
import {setPositionTag} from '@/lib/tags';
import {
  activeCue as selectActiveCue,
  currentAssText,
  currentShapesText,
  isDirty as selectIsDirty,
  useSubtitleEditor,
} from '@/store/subtitle-editor';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/ui/dialog';
import Hint from '@/ui/Hint';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/ui/tabs';

export type {SubtitleEditorVideo} from '@/components/PreviewPlayer';

/** 저장할 때 host 에 넘기는 것. */
export interface SubtitleEditorSavePayload {
  /** 도형이 구워진 ASS 전문. 어느 플레이어에서나 그대로 보인다. */
  ass: string;
  /** 도형 트랙(편집 가능한 원본). 사이드카로 따로 두면 다시 열어 이어서 고친다(`toSidecar`). */
  shapes: ShapeTrack[];
}

export interface SubtitleEditorProps {
  /** 문서를 가리키는 키. 바뀌면 처음 값을 다시 읽고 되돌리기 기록을 비운다. */
  documentKey: string;
  /** 동영상. 없으면 무대는 문서 좌표계 비의 빈 상자다. */
  video?: SubtitleEditorVideo | null;
  /** 처음 자막(ASS 전문). SRT · WebVTT 는 host 가 `core` 의 변환기(`convertToAss`)로 바꿔 넘긴다. */
  initialAss: string;
  /** 처음 도형 트랙(사이드카에서 읽은 것, `fromSidecar`). 없으면 빈 목록. */
  initialShapes?: readonly ShapeTrack[];
  /** 저장 단추와 저장 단축키를 숨기고 "읽기 전용" 을 표시한다. 화면 안의 편집은 막지 않는다. */
  readOnly?: boolean;
  /** 저장. 없으면 저장 단추를 그리지 않는다. 성공하면 편집기가 바뀜 표시를 지운다. */
  onSave?(payload: SubtitleEditorSavePayload): Promise<void>;
  /** 바뀜 상태가 바뀔 때(처음 값 포함). 떠나기 확인 등 host 의 일에 쓴다. */
  onDirtyChange?(dirty: boolean): void;
  /** 한글 폴백 글꼴의 주소(`@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 등). */
  fallbackFontUrl?: string;
  /** 원문 편집기의 밝기. 없으면 `<html>` 의 `dark` · `light` 클래스와 OS 설정을 따른다. */
  colorScheme?: ColorScheme;
  /** 머리 막대의 왼쪽(제목 · 빵부스러기 등). */
  headerStart?: ReactNode;
  /** 머리 막대의 오른쪽 끝(돌아가기 · 내보내기 등). */
  headerEnd?: ReactNode;
  /**
   * host 의 명령. 도구 메뉴의 구분선 아래(`group` 별)와 명령 찾기에 보이고, `shortcut`(`'Mod+S'` 꼴)을 키로 묶는다.
   * 편집기의 단축키와 겹치면 편집기 것이 이긴다.
   */
  commands?: readonly SubtitleEditorCommand[];
  className?: string;
}

/** 영상 길이를 모를 때(동영상 없음 · 메타데이터 전) 타임라인을 마지막 큐 뒤로 더 그리는 길이(초). 큐를 뒤로 끌 자리다. */
const UNKNOWN_DURATION_TAIL_SECONDS = 30;

/** 미리보기를 다시 그리기 전 기다리는 시간. 타건마다 재렌더하면 입력이 끊긴다. */
const PREVIEW_DEBOUNCE_MS = 300;

/** 영상 길이(초). 아직 모르거나 끝이 없으면 0 이다(타임라인은 큐의 끝까지 그린다). */
function readDuration(el: HTMLVideoElement | null): number {
  return el && Number.isFinite(el.duration) ? el.duration : 0;
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * ASS 자막 편집기(docs/guides/api.md). 미리보기(동영상 + 자막 + 도형) · 타임라인 · 큐 편집 · 큐 목록과 스타일 ·
 * 원문 · 찾기 · 시간 이동 대화상자를 한 화면에 둔다. 서버를 모른다: 처음 자막과 도형은 prop 으로 받고 저장은
 * `onSave` 로 돌려준다.
 *
 * 상태는 모듈 수준의 스토어(`useSubtitleEditor`) 하나에 있다. 한 페이지에 편집기를 하나만 그린다.
 */
export default function SubtitleEditor({
  documentKey,
  video = null,
  initialAss,
  initialShapes,
  readOnly = false,
  onSave,
  onDirtyChange,
  fallbackFontUrl,
  colorScheme,
  headerStart,
  headerEnd,
  commands,
  className,
}: SubtitleEditorProps) {
  const {t} = useSubtitleI18n();
  const canSave = !readOnly && onSave !== undefined;

  const doc = useSubtitleEditor(state => state.doc);
  const selectedCueIds = useSubtitleEditor(state => state.selectedCueIds);
  const activeCueId = useSubtitleEditor(state => state.activeCueId);
  const load = useSubtitleEditor(state => state.load);
  const reset = useSubtitleEditor(state => state.reset);
  const addCue = useSubtitleEditor(state => state.addCue);
  const duplicateCue = useSubtitleEditor(state => state.duplicateCue);
  const insertCueRelative = useSubtitleEditor(state => state.insertCueRelative);
  const removeCues = useSubtitleEditor(state => state.removeCues);
  const updateCue = useSubtitleEditor(state => state.updateCue);
  const setCueKind = useSubtitleEditor(state => state.setCueKind);
  const shiftCues = useSubtitleEditor(state => state.shiftCues);
  const bulkPatchCues = useSubtitleEditor(state => state.bulkPatchCues);
  const setCueSelection = useSubtitleEditor(state => state.setCueSelection);
  const applyCuePatches = useSubtitleEditor(state => state.applyCuePatches);
  const selectCue = useSubtitleEditor(state => state.selectCue);
  const toggleCueSelection = useSubtitleEditor(state => state.toggleCueSelection);
  const extendCueSelection = useSubtitleEditor(state => state.extendCueSelection);
  const upsertStyle = useSubtitleEditor(state => state.upsertStyle);
  const removeStyle = useSubtitleEditor(state => state.removeStyle);
  const replaceDocument = useSubtitleEditor(state => state.replaceDocument);
  const shapeTracks = useSubtitleEditor(state => state.shapeTracks);
  const selectedShapeId = useSubtitleEditor(state => state.selectedShapeId);
  const addShapeTrack = useSubtitleEditor(state => state.addShapeTrack);
  const updateShapeTrack = useSubtitleEditor(state => state.updateShapeTrack);
  const removeShapeTrack = useSubtitleEditor(state => state.removeShapeTrack);
  const selectShape = useSubtitleEditor(state => state.selectShape);
  const selectedShape = useMemo(
    () => shapeTracks.find(track => track.id === selectedShapeId) ?? null,
    [shapeTracks, selectedShapeId]
  );
  const putShapeKeyframe = useSubtitleEditor(state => state.putShapeKeyframe);
  const removeShapeKeyframe = useSubtitleEditor(state => state.removeShapeKeyframe);
  const moveShapeKeyframe = useSubtitleEditor(state => state.moveShapeKeyframe);
  const shiftShapeTrack = useSubtitleEditor(state => state.shiftShapeTrack);
  // 타임라인에서 도형을 끄는 동안의 트랙. 미리보기의 도형 캔버스가 따라 그린다.
  const [shapeDraft, setShapeDraft] = useState<ShapeTrack | null>(null);
  const canvasTracks = useMemo(
    () =>
      shapeDraft
        ? shapeTracks.map(track => (track.id === shapeDraft.id ? shapeDraft : track))
        : shapeTracks,
    [shapeTracks, shapeDraft]
  );
  const markSaved = useSubtitleEditor(state => state.markSaved);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  // 전체 화면으로 키울 무대(영상 + 자막 + 도형).
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const [aspect, setAspect] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [tool, setTool] = useState<ShapeKind | null>(null);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<FindMode | null>(null);
  // 열 때마다 늘려 이미 열린 막대도 찾기 칸에 다시 초점을 준다.
  const [findFocus, setFindFocus] = useState(0);
  const openFind = useCallback((mode: FindMode) => {
    setSearchMode(mode);
    setFindFocus(n => n + 1);
  }, []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // 1024px 이상에서만 접는다. 상태는 저장하지 않는다.
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'styles'>(
    'properties'
  );
  const [styleFocus, setStyleFocus] = useState<string | null>(null);
  const [rawOpen, setRawOpen] = useState(false);
  const [searchOptions, setSearchOptions] = useState<SearchOptions>({query: ''});

  const assText = doc ? currentAssText({...useSubtitleEditor.getState(), doc}) : '';
  const previewText = useDebounced(assText, PREVIEW_DEBOUNCE_MS);
  // 미리보기에서 기준점을 끄는 동안의 줄 글. 미리보기는 이것을 곧바로 그린다(늦추지 않는다).
  const [anchorDraft, setAnchorDraft] = useState<{id: string; text: string} | null>(
    null
  );
  const draftAssText = useMemo(() => {
    if (!anchorDraft || !doc) return null;
    const cues = doc.cues.map(cue =>
      cue.id === anchorDraft.id ? {...cue, text: anchorDraft.text} : cue
    );
    return currentAssText({...useSubtitleEditor.getState(), doc: {...doc, cues}});
  }, [anchorDraft, doc]);
  const dirty = useSubtitleEditor(selectIsDirty);
  const editedCue = useSubtitleEditor(selectActiveCue);
  // 베이킹 산출물은 도형 트랙에서 파생된 것이라 큐 목록·타임라인에서 감춘다.
  const authoredCues = useMemo(
    () => (doc ? doc.cues.filter(cue => !isBakedCue(cue)) : []),
    [doc]
  );
  const visibleCues = useMemo(
    () => cuesAt(authoredCues, currentTime),
    [authoredCues, currentTime]
  );
  const timelineDuration =
    duration > 0
      ? duration
      : Math.max(0, ...authoredCues.map(cue => cue.end)) +
        UNKNOWN_DURATION_TAIL_SECONDS;
  const playRes = useMemo(
    () => (doc ? playResolution(doc) : {width: 1920, height: 1080}),
    [doc]
  );

  // ── 문서 읽기 ───────────────────────────────────────────────────────────────
  // 처음 값은 documentKey 가 바뀔 때만 다시 읽는다(편집 중에 host 가 같은 문서의 새 글자를 넘겨도 덮지 않는다).
  // 그리기 전에 읽어야 앞 문서가 한 번 그려지지 않는다(layout effect).
  const initialRef = useRef({initialAss, initialShapes});
  useLayoutEffect(() => {
    initialRef.current = {initialAss, initialShapes};
  }, [initialAss, initialShapes]);
  useLayoutEffect(() => {
    const {initialAss: text, initialShapes: shapes} = initialRef.current;
    // 사이드카가 있으면 문서 안의 구운 줄을 걷어 내고 사이드카의 트랙으로 다시 굽는다(스토어의 load). 파서
    // (ass-compiler)는 망가진 글자에도 던지지 않고 읽을 수 있는 만큼 읽는다.
    load(text, [...(shapes ?? [])]);
  }, [documentKey, load]);

  // 편집기를 내리면 편집 내용을 남겨 두지 않는다.
  useEffect(() => () => reset(), [reset]);

  // 바뀜 상태를 host 에 알린다.
  const onDirtyChangeRef = useRef(onDirtyChange);
  useEffect(() => {
    onDirtyChangeRef.current = onDirtyChange;
  }, [onDirtyChange]);
  useEffect(() => {
    onDirtyChangeRef.current?.(dirty);
  }, [dirty]);

  // ── 재생 위치 구독 ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!videoEl) return;
    const onTime = () => setCurrentTime(videoEl.currentTime);
    videoEl.addEventListener('timeupdate', onTime);
    videoEl.addEventListener('seeked', onTime);
    return () => {
      videoEl.removeEventListener('timeupdate', onTime);
      videoEl.removeEventListener('seeked', onTime);
    };
  }, [videoEl]);

  // 상자 비율은 실제 영상 비율을 따른다 — 문서 좌표계(PlayRes)만 믿으면 4:3
  // 영상이 16:9 상자 안에서 레터박스로 잘려 보인다. 메타데이터가 오기 전에는
  // 문서 비율이 가장 나은 짐작이다.
  const stageAspect =
    (video ? aspect : null) ??
    (playRes.height > 0 ? playRes.width / playRes.height : DEFAULT_ASPECT);

  // 이펙트가 아니라 콜백 ref 에서 읽는다 — 엘리먼트를 건네받는 그 순간이
  // 메타데이터가 이미 와 있을 수도 있는 유일한 지점이다.
  const handleVideoElement = useCallback((el: HTMLVideoElement | null) => {
    setVideoEl(el);
    setAspect(videoAspect(el));
    setDuration(readDuration(el));
  }, []);

  // 메타데이터는 나중에 올 수도 있다. 크기가 바뀌면(회전·트랙 교체) 다시 읽는다.
  useEffect(() => {
    if (!videoEl) return;
    const read = () => {
      setAspect(videoAspect(videoEl));
      setDuration(readDuration(videoEl));
    };
    videoEl.addEventListener('loadedmetadata', read);
    videoEl.addEventListener('durationchange', read);
    videoEl.addEventListener('resize', read);
    return () => {
      videoEl.removeEventListener('loadedmetadata', read);
      videoEl.removeEventListener('durationchange', read);
      videoEl.removeEventListener('resize', read);
    };
  }, [videoEl]);

  // 동영상이 없어도 재생 위치(타임라인의 바늘)는 옮긴다. 새 큐가 그 시각에 생긴다.
  const seek = useCallback(
    (seconds: number) => {
      if (videoEl) seekVideo(videoEl, seconds);
      setCurrentTime(seconds);
    },
    [videoEl]
  );

  // 한 프레임 옮기기. 영상이 없으면 1/30초씩 재생 위치를 옮긴다.
  const frameSeconds = useFrameDuration(videoEl);
  const stepFrameBy = useCallback(
    (direction: 1 | -1) => {
      if (videoEl) stepVideoFrame(videoEl, frameSeconds(), direction);
      else setCurrentTime(time => stepFrame(time, DEFAULT_FRAME_SECONDS, direction));
    },
    [videoEl, frameSeconds]
  );

  /** 앞 · 뒤 줄로: 그 줄의 시작으로 가고 그 줄을 고른다. */
  const goToCue = useCallback(
    (direction: 1 | -1) => {
      const cue =
        direction > 0
          ? nextCue(authoredCues, currentTime)
          : previousCue(authoredCues, currentTime);
      if (!cue) return;
      selectCue(cue.id);
      seek(cue.start);
    },
    [authoredCues, currentTime, selectCue, seek]
  );

  // Enter 는 다음 줄로 넘어가고, 마지막 줄이면 새 줄을 만든다 — 받아쓰기를
  // 하는 동안 마우스로 돌아가지 않아도 되게 하는 것이 이 편집기의 요점이다.
  const commitAndAdvance = useCallback(() => {
    const cues = authoredCues;
    const index = cues.findIndex(cue => cue.id === activeCueId);
    const next = cues[index + 1];
    if (next) {
      selectCue(next.id);
      seek(next.start);
      return;
    }
    const last = cues[cues.length - 1];
    const start = last ? last.end : currentTime;
    addCue({start, end: start + 2});
  }, [authoredCues, activeCueId, selectCue, seek, addCue, currentTime]);

  // ── 찾기·바꾸기 ────────────────────────────────────────────────────────────
  // 매치는 조건이나 문서가 바뀔 때만 다시 센다. 다이얼로그는 결과만 받아 그린다.
  const searchResult = useMemo(
    () => findMatches(authoredCues, searchOptions),
    [authoredCues, searchOptions]
  );
  const searchError = isSearchError(searchResult) ? searchResult.message : null;
  const searchMatches = useMemo(
    () => (isSearchError(searchResult) ? [] : searchResult.matches),
    [searchResult]
  );

  const matchIds = useMemo(
    () => new Set(searchMatches.map(match => match.cueId)),
    [searchMatches]
  );
  const matchPosition = useMemo(() => {
    const at = searchMatches.findIndex(match => match.cueId === activeCueId);
    return at < 0 ? null : at + 1;
  }, [searchMatches, activeCueId]);
  const closeFind = useCallback(() => {
    setSearchMode(null);
    setSearchOptions({query: ''});
  }, []);

  const findNext = useCallback(
    (backwards: boolean) => {
      const current = authoredCues.findIndex(cue => cue.id === activeCueId);
      const match = nextMatch(searchMatches, current, backwards);
      if (!match) return;
      selectCue(match.cueId);
      seek(authoredCues[match.index].start);
    },
    [authoredCues, activeCueId, searchMatches, selectCue, seek]
  );

  const replaceInActive = useCallback(
    (replacement: string) => {
      const match = searchMatches.find(item => item.cueId === activeCueId);
      // 활성 줄이 안 맞으면 먼저 그 줄로 옮긴다 — 엉뚱한 줄을 고치지 않는다.
      if (!match) {
        findNext(false);
        return;
      }
      const result = replaceAll(
        authoredCues.filter(cue => cue.id === match.cueId),
        searchOptions,
        replacement
      );
      if (isSearchError(result)) return;
      for (const patch of result.patches) {
        updateCue(patch.cueId, {[patch.field]: patch.value});
      }
      findNext(false);
    },
    [searchMatches, activeCueId, authoredCues, searchOptions, updateCue, findNext]
  );

  const replaceEverywhere = useCallback(
    (replacement: string) => {
      const result = replaceAll(authoredCues, searchOptions, replacement);
      if (isSearchError(result) || result.patches.length === 0) return;
      // 한 스텝으로 남기려면 문서를 한 번만 갈아야 한다.
      applyCuePatches(
        result.patches.map(patch => ({
          id: patch.cueId,
          patch: {[patch.field]: patch.value},
        }))
      );
    },
    [authoredCues, searchOptions, applyCuePatches]
  );

  // 클릭 조합을 선택 액션으로. 범위·토글 계산은 스토어가 문서 순서를 알고 있어야
  // 하므로 전부 스토어에 맡긴다.
  const handleSelectCue = useCallback(
    (id: string, mode: 'replace' | 'toggle' | 'extend') => {
      if (mode === 'toggle') toggleCueSelection(id);
      else if (mode === 'extend') extendCueSelection(id);
      else {
        selectCue(id);
        // 하나를 고르면 그 줄의 시작으로 간다. 재생 중이면 옮긴 뒤 계속 재생한다.
        const cue = authoredCues.find(item => item.id === id);
        if (cue) seek(cue.start);
      }
    },
    [selectCue, toggleCueSelection, extendCueSelection, authoredCues, seek]
  );

  // ── 저장 ────────────────────────────────────────────────────────────────────
  const save = useCallback(async () => {
    const handler = onSave;
    if (readOnly || !handler || !useSubtitleEditor.getState().doc) return;
    setSaving(true);
    setError(null);
    const state = useSubtitleEditor.getState();
    const text = currentAssText(state);
    const shapes = currentShapesText(state);
    try {
      await handler({ass: text, shapes: state.shapeTracks});
      markSaved(text, shapes);
      setSavedAt(Date.now());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }, [readOnly, markSaved, onSave]);

  /** 편집기의 명령. 도구 메뉴 · 단축키 안내 · 명령 찾기가 함께 쓰고, 단축키도 여기서 묶는다. */
  const editorCommands = useMemo<EditorCommand[]>(() => {
    const stamp = (edge: 'start' | 'end') => {
      const cue = doc?.cues.find(item => item.id === activeCueId);
      if (!cue) return;
      const at = currentTime;
      if (edge === 'start') updateCue(cue.id, {start: at, end: Math.max(cue.end, at)});
      else updateCue(cue.id, {end: at, start: Math.min(cue.start, at)});
    };
    const temporal = () => useSubtitleEditor.temporal.getState();
    return [
      // 저장할 수 없으면 Ctrl/Cmd+S 는 host 의 명령이나 브라우저에 맡긴다.
      ...(canSave
        ? [
            {
              id: 'save',
              label: t('subtitleEditor.save'),
              group: 'file',
              shortcut: 'Mod+S',
              source: 'editor',
              run: () => void save(),
            } satisfies EditorCommand,
          ]
        : []),
      {
        id: 'undo',
        label: t('subtitleEditor.undo'),
        group: 'edit',
        shortcut: 'Mod+Z',
        source: 'editor',
        run: () => temporal().undo(),
      },
      {
        id: 'redo',
        label: t('subtitleEditor.redo'),
        group: 'edit',
        shortcut: 'Mod+Shift+Z',
        source: 'editor',
        run: () => temporal().redo(),
      },
      {
        id: 'find',
        label: t('subtitleEditor.commandFind'),
        group: 'edit',
        shortcut: 'Mod+F',
        source: 'editor',
        disabled: !doc,
        run: () => openFind('find'),
      },
      {
        id: 'replace',
        label: t('subtitleEditor.commandReplace'),
        group: 'tools',
        shortcut: 'Mod+H',
        source: 'editor',
        disabled: !doc,
        run: () => openFind('replace'),
      },
      {
        // Aegisub 의 Shift Times 단축키.
        id: 'shift-times',
        label: t('subtitleEditor.commandShiftTimes'),
        group: 'tools',
        shortcut: 'Mod+I',
        source: 'editor',
        disabled: !doc,
        run: () => setShiftOpen(true),
      },
      {
        id: 'raw',
        label: t('subtitleEditor.commandRaw'),
        group: 'tools',
        source: 'editor',
        disabled: !doc,
        run: () => setRawOpen(true),
      },
      {
        id: 'shortcuts',
        label: t('subtitleEditor.commandShortcuts'),
        group: 'tools',
        shortcut: '?',
        source: 'editor',
        run: () => setShortcutsOpen(true),
      },
      {
        id: 'stamp-start',
        label: t('subtitleEditor.commandStampStart'),
        group: 'cue',
        shortcut: '[',
        source: 'editor',
        disabled: activeCueId === null,
        run: () => stamp('start'),
      },
      {
        id: 'stamp-end',
        label: t('subtitleEditor.commandStampEnd'),
        group: 'cue',
        shortcut: ']',
        source: 'editor',
        disabled: activeCueId === null,
        run: () => stamp('end'),
      },
      {
        id: 'frame-back',
        label: t('subtitleEditor.commandFrameBack'),
        group: 'playback',
        shortcut: ',',
        source: 'editor',
        run: () => stepFrameBy(-1),
      },
      {
        id: 'frame-forward',
        label: t('subtitleEditor.commandFrameForward'),
        group: 'playback',
        shortcut: '.',
        source: 'editor',
        run: () => stepFrameBy(1),
      },
    ];
  }, [
    t,
    canSave,
    doc,
    activeCueId,
    currentTime,
    updateCue,
    save,
    openFind,
    stepFrameBy,
  ]);

  const drawLabels = useMemo(
    () => ({
      draw: t('subtitleEditor.shapeDraw'),
      cancel: t('subtitleEditor.shapeDrawCancel'),
      polygon: t('subtitleEditor.shapePolygon'),
      polyline: t('subtitleEditor.shapePolyline'),
      rectangle: t('subtitleEditor.shapeRectangle'),
      line: t('subtitleEditor.shapeLine'),
      point: t('subtitleEditor.shapePoint'),
      circle: t('subtitleEditor.shapeCircle'),
    }),
    [t]
  );

  // 명령 찾기에서 닿는 나머지 편집기 명령. 모두 화면의 단추나 메뉴로도 닿는다.
  const moreCommands = useMemo<EditorCommand[]>(() => {
    const editable = !!doc && !readOnly;
    const selected = doc ? doc.cues.filter(cue => selectedCueIds.includes(cue.id)) : [];
    const allComments =
      selected.length > 0 && selected.every(cue => cue.kind === 'comment');
    const shape = shapeTracks.find(track => track.id === selectedShapeId) ?? null;
    const kinds: ShapeKind[] = [
      'rectangle',
      'circle',
      'line',
      'polyline',
      'polygon',
      'point',
    ];
    return [
      {
        id: 'palette',
        label: t('subtitleEditor.commandPalette'),
        group: 'tools',
        shortcut: 'Mod+K',
        source: 'editor',
        run: () => setPaletteOpen(true),
      },
      {
        id: 'play-pause',
        label: t('subtitleEditor.commandPlayPause'),
        group: 'playback',
        keywords: 'space k',
        source: 'editor',
        disabled: !videoEl,
        run: () => {
          if (videoEl) togglePlayback(videoEl);
        },
      },
      {
        id: 'previous-cue',
        label: t('subtitleEditor.playerPreviousCue'),
        group: 'playback',
        source: 'editor',
        disabled: !doc,
        run: () => goToCue(-1),
      },
      {
        id: 'next-cue',
        label: t('subtitleEditor.playerNextCue'),
        group: 'playback',
        source: 'editor',
        disabled: !doc,
        run: () => goToCue(1),
      },
      {
        id: 'add-cue',
        label: t('subtitleEditor.stageAddCue'),
        group: 'cue',
        source: 'editor',
        disabled: !editable,
        run: () => addCue({start: currentTime, end: currentTime + 2}),
      },
      {
        id: 'duplicate-cue',
        label: t('subtitleEditor.duplicateCue'),
        group: 'cue',
        source: 'editor',
        disabled: !editable || activeCueId === null,
        run: () => {
          if (activeCueId) duplicateCue(activeCueId);
        },
      },
      {
        id: 'delete-cue',
        label: t('subtitleEditor.deleteCue'),
        group: 'cue',
        source: 'editor',
        disabled: !editable || selectedCueIds.length === 0,
        run: () => removeCues(selectedCueIds),
      },
      {
        id: 'toggle-comment',
        label: allComments
          ? t('subtitleEditor.gridMakeDialogue')
          : t('subtitleEditor.gridMakeComment'),
        group: 'cue',
        source: 'editor',
        disabled: !editable || selectedCueIds.length === 0,
        run: () => setCueKind(selectedCueIds, allComments ? 'dialogue' : 'comment'),
      },
      {
        id: 'styles-tab',
        label: t('subtitleEditor.commandStylesTab'),
        group: 'view',
        source: 'editor',
        disabled: !doc,
        run: () => {
          setInspectorOpen(true);
          setInspectorTab('styles');
        },
      },
      {
        id: 'toggle-inspector',
        label: inspectorOpen
          ? t('subtitleEditor.inspectorHide')
          : t('subtitleEditor.inspectorShow'),
        group: 'view',
        source: 'editor',
        disabled: !doc,
        run: () => setInspectorOpen(open => !open),
      },
      ...kinds.map((kind): EditorCommand => ({
        id: `draw-${kind}`,
        label: `${drawLabels.draw}: ${drawLabels[kind]}`,
        group: 'shape',
        source: 'editor',
        disabled: !editable,
        run: () => setTool(kind),
      })),
      {
        id: 'put-keyframe',
        label: t('subtitleEditor.shapeKeyframe'),
        group: 'shape',
        source: 'editor',
        disabled: !editable || shape === null,
        run: () => {
          if (!shape) return;
          const points = keyframeShapeAt(shape, currentTime);
          if (points) putShapeKeyframe(shape.id, currentTime, points);
        },
      },
    ];
  }, [
    t,
    doc,
    readOnly,
    selectedCueIds,
    activeCueId,
    shapeTracks,
    selectedShapeId,
    videoEl,
    currentTime,
    inspectorOpen,
    drawLabels,
    goToCue,
    addCue,
    duplicateCue,
    removeCues,
    setCueKind,
    putShapeKeyframe,
  ]);

  const allCommands = useMemo<EditorCommand[]>(
    () => [
      ...editorCommands,
      ...moreCommands,
      ...(commands ?? []).map(command => ({...command, source: 'host' as const})),
    ],
    [editorCommands, moreCommands, commands]
  );
  const paletteCommands = useMemo(
    () =>
      allCommands.filter(
        command => !(command.source === 'editor' && command.id === 'palette')
      ),
    [allCommands]
  );
  const commandGroups = useMemo(
    () => ({
      file: t('subtitleEditor.commandGroupFile'),
      edit: t('subtitleEditor.shortcutGroupEdit'),
      tools: t('subtitleEditor.tools'),
      cue: t('subtitleEditor.shortcutGroupCue'),
      playback: t('subtitleEditor.shortcutGroupPlayback'),
      view: t('subtitleEditor.commandGroupView'),
      shape: t('subtitleEditor.commandGroupShape'),
    }),
    [t]
  );
  const commandsRef = useRef(allCommands);
  useEffect(() => {
    commandsRef.current = allCommands;
  }, [allCommands]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      // 앞의 것(편집기 명령)이 이긴다. 수식 키가 없는 단축키는 글을 쓰는 중이면 걸리지 않는다.
      const command = findCommandForKey(
        commandsRef.current,
        e,
        isTypingTarget(e.target)
      );
      if (!command) return;
      e.preventDefault();
      command.run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const timelineLabels = useMemo(
    () => ({
      zoomIn: t('subtitleEditor.zoomIn'),
      zoomOut: t('subtitleEditor.zoomOut'),
      ruler: t('subtitleEditor.seek'),
      empty: t('subtitleEditor.emptyTimeline'),
      shapes: t('subtitleEditor.shapeTools'),
      shapesEmpty: t('subtitleEditor.shapeEmpty'),
    }),
    [t]
  );

  // 스타일 삭제 전에 "몇 개 큐가 쓰고 있는지" 보여 주기 위한 집계.
  const styleUsage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cue of doc?.cues ?? []) {
      counts[cue.style] = (counts[cue.style] ?? 0) + 1;
    }
    return counts;
  }, [doc]);

  const styleLabels = useMemo(
    () => ({
      add: t('subtitleEditor.styleAdd'),
      duplicate: t('subtitleEditor.styleDuplicate'),
      delete: t('subtitleEditor.styleDelete'),
      name: t('subtitleEditor.styleName'),
      font: t('subtitleEditor.styleFont'),
      size: t('subtitleEditor.styleSize'),
      primary: t('subtitleEditor.stylePrimary'),
      secondary: t('subtitleEditor.styleSecondary'),
      outlineColour: t('subtitleEditor.styleOutlineColour'),
      back: t('subtitleEditor.styleBack'),
      bold: t('subtitleEditor.styleBold'),
      italic: t('subtitleEditor.styleItalic'),
      underline: t('subtitleEditor.styleUnderline'),
      strikeOut: t('subtitleEditor.styleStrikeOut'),
      outline: t('subtitleEditor.styleOutline'),
      shadow: t('subtitleEditor.styleShadow'),
      alignment: t('subtitleEditor.styleAlignment'),
      marginL: t('subtitleEditor.styleMarginL'),
      marginR: t('subtitleEditor.styleMarginR'),
      marginV: t('subtitleEditor.styleMarginV'),
      scaleX: t('subtitleEditor.styleScaleX'),
      scaleY: t('subtitleEditor.styleScaleY'),
      spacing: t('subtitleEditor.styleSpacing'),
      angle: t('subtitleEditor.styleAngle'),
      borderStyle: t('subtitleEditor.styleBorderStyle'),
      opacity: t('subtitleEditor.styleOpacity'),
      inUse: t('subtitleEditor.styleInUse'),
      lastStyle: t('subtitleEditor.styleLast'),
      advanced: t('subtitleEditor.inspectorAdvanced'),
      sample: t('subtitleEditor.styleSample'),
    }),
    [t]
  );

  const rawLabels = useMemo(
    () => ({
      apply: t('subtitleEditor.rawApply'),
      revert: t('subtitleEditor.rawRevert'),
      hint: t('subtitleEditor.rawHint'),
      parseError: t('subtitleEditor.rawParseError'),
      dirty: t('subtitleEditor.rawDirty'),
    }),
    [t]
  );

  const shapeLabels = useMemo(
    () => ({
      shape: t('subtitleEditor.shapeSection'),
      name: t('subtitleEditor.shapeName'),
      kind: t('subtitleEditor.shapeKind'),
      color: t('subtitleEditor.shapeColor'),
      opacity: t('subtitleEditor.styleOpacity'),
      width: t('subtitleEditor.shapeWidth'),
      keyframes: t('subtitleEditor.shapeKeyframes'),
      keyframe: t('subtitleEditor.shapeKeyframe'),
      removeKeyframe: t('subtitleEditor.shapeRemoveKeyframe'),
      advanced: t('subtitleEditor.inspectorAdvanced'),
      step: t('subtitleEditor.shapeStep'),
      deleteTrack: t('subtitleEditor.shapeDeleteTrack'),
      kinds: {
        polygon: t('subtitleEditor.shapePolygon'),
        polyline: t('subtitleEditor.shapePolyline'),
        rectangle: t('subtitleEditor.shapeRectangle'),
        line: t('subtitleEditor.shapeLine'),
        point: t('subtitleEditor.shapePoint'),
        circle: t('subtitleEditor.shapeCircle'),
      },
    }),
    [t]
  );

  const searchLabels = useMemo(
    () => ({
      query: t('subtitleEditor.searchQuery'),
      replacement: t('subtitleEditor.searchReplacement'),
      field: t('subtitleEditor.searchField'),
      fieldText: t('subtitleEditor.text'),
      fieldActor: t('subtitleEditor.actor'),
      fieldStyle: t('subtitleEditor.style'),
      fieldEffect: t('subtitleEditor.gridEffect'),
      matchCase: t('subtitleEditor.searchMatchCase'),
      useRegex: t('subtitleEditor.searchUseRegex'),
      findNext: t('subtitleEditor.searchNext'),
      findPrevious: t('subtitleEditor.searchPrevious'),
      selectAll: t('subtitleEditor.searchSelectAll'),
      replace: t('subtitleEditor.searchReplace'),
      replaceAll: t('subtitleEditor.searchReplaceAll'),
      toggleReplace: t('subtitleEditor.searchToggleReplace'),
      close: t('subtitleEditor.searchClose'),
      noMatches: t('subtitleEditor.searchNoMatches'),
      matchCount: t('subtitleEditor.searchMatchCount'),
    }),
    [t]
  );

  const shiftLabels = useMemo(
    () => ({
      title: t('subtitleEditor.shiftTitle'),
      description: t('subtitleEditor.shiftDescription'),
      amount: t('subtitleEditor.shiftAmount'),
      amountHint: t('subtitleEditor.shiftAmountHint'),
      invalid: t('subtitleEditor.shiftInvalid'),
      direction: t('subtitleEditor.shiftDirection'),
      forward: t('subtitleEditor.shiftForward'),
      backward: t('subtitleEditor.shiftBackward'),
      scope: t('subtitleEditor.shiftScope'),
      scopeAll: t('subtitleEditor.shiftScopeAll'),
      scopeSelected: t('subtitleEditor.shiftScopeSelected'),
      field: t('subtitleEditor.shiftField'),
      fieldBoth: t('subtitleEditor.shiftFieldBoth'),
      fieldStart: t('subtitleEditor.shiftFieldStart'),
      fieldEnd: t('subtitleEditor.shiftFieldEnd'),
      apply: t('subtitleEditor.shiftApply'),
      cancel: t('subtitleEditor.shiftCancel'),
      noSelection: t('subtitleEditor.shiftNoSelection'),
    }),
    [t]
  );

  const cueInspectorLabels = useMemo(
    () => ({
      time: t('subtitleEditor.inspectorTime'),
      start: t('subtitleEditor.start'),
      end: t('subtitleEditor.end'),
      duration: t('subtitleEditor.editDuration'),
      toPlayhead: t('subtitleEditor.inspectorToPlayhead'),
      style: t('subtitleEditor.style'),
      reading: t('subtitleEditor.inspectorReading'),
      characters: t('subtitleEditor.editCharacters'),
      cps: t('subtitleEditor.editCps'),
      readingHint: t('subtitleEditor.inspectorReadingHint'),
      advanced: t('subtitleEditor.inspectorAdvanced'),
      comment: t('subtitleEditor.inspectorComment'),
      layer: t('subtitleEditor.gridLayerFull'),
      actor: t('subtitleEditor.actor'),
      effect: t('subtitleEditor.gridEffect'),
      marginL: t('subtitleEditor.styleMarginL'),
      marginR: t('subtitleEditor.styleMarginR'),
      marginV: t('subtitleEditor.styleMarginV'),
      position: t('subtitleEditor.inspectorPosition'),
      alignment: t('subtitleEditor.inspectorAlignment'),
      positionX: t('subtitleEditor.inspectorPositionX'),
      positionY: t('subtitleEditor.inspectorPositionY'),
      lineOnly: t('subtitleEditor.inspectorLineOnly'),
      fromStyle: t('subtitleEditor.inspectorFromStyle'),
      useStyle: t('subtitleEditor.inspectorUseStyle'),
      moveLocked: t('subtitleEditor.inspectorMoveLocked'),
      fade: t('subtitleEditor.inspectorFade'),
      fadeIn: t('subtitleEditor.inspectorFadeIn'),
      fadeOut: t('subtitleEditor.inspectorFadeOut'),
      fadeComplex: t('subtitleEditor.inspectorFadeComplex'),
    }),
    [t]
  );

  const anchorLabels = useMemo(
    () => ({
      anchor: t('subtitleEditor.anchorLabel'),
      moving: t('subtitleEditor.anchorMoving'),
    }),
    [t]
  );

  const multiLabels = useMemo(
    () => ({
      selected: t('subtitleEditor.multiSelected'),
      style: t('subtitleEditor.style'),
      layer: t('subtitleEditor.gridLayerFull'),
      apply: t('subtitleEditor.multiApply'),
      shift: t('subtitleEditor.shiftTitle'),
      shiftSeconds: t('subtitleEditor.multiShiftSeconds'),
      shiftBoth: t('subtitleEditor.shiftFieldBoth'),
      shiftStart: t('subtitleEditor.shiftFieldStart'),
      shiftEnd: t('subtitleEditor.shiftFieldEnd'),
      makeComment: t('subtitleEditor.gridMakeComment'),
      makeDialogue: t('subtitleEditor.gridMakeDialogue'),
      delete: t('subtitleEditor.deleteCue'),
    }),
    [t]
  );

  // 여러 줄을 골랐을 때 속성 패널이 보일 공통 값.
  const selectionSummary = useMemo(() => {
    const picked = authoredCues.filter(cue => selectedCueIds.includes(cue.id));
    const styleNames = new Set(picked.map(cue => cue.style));
    return {
      style: styleNames.size === 1 ? [...styleNames][0] : null,
      allCommented: picked.length > 0 && picked.every(cue => cue.kind === 'comment'),
    };
  }, [authoredCues, selectedCueIds]);

  const listLabels = useMemo(
    () => ({
      add: t('subtitleEditor.addCue'),
      rows: t('subtitleEditor.listRows'),
      fastOnly: t('subtitleEditor.listFastOnly'),
      empty: t('subtitleEditor.emptyCues'),
      emptyFiltered: t('subtitleEditor.listEmptyFiltered'),
      comment: t('subtitleEditor.comment'),
      selected: t('subtitleEditor.gridSelected'),
      rowMenu: t('subtitleEditor.listRowMenu'),
      insertBefore: t('subtitleEditor.gridInsertBefore'),
      insertAfter: t('subtitleEditor.gridInsertAfter'),
      duplicate: t('subtitleEditor.duplicateCue'),
      delete: t('subtitleEditor.deleteCue'),
      makeComment: t('subtitleEditor.gridMakeComment'),
      makeDialogue: t('subtitleEditor.gridMakeDialogue'),
      setStyle: t('subtitleEditor.gridSetStyle'),
      setLayer: t('subtitleEditor.gridSetLayer'),
      shiftTimes: t('subtitleEditor.shiftTitle') + '…',
      clearSelection: t('subtitleEditor.listClearSelection'),
      text: t('subtitleEditor.text'),
      bold: t('subtitleEditor.styleBold'),
      italic: t('subtitleEditor.styleItalic'),
      underline: t('subtitleEditor.styleUnderline'),
      strikeOut: t('subtitleEditor.styleStrikeOut'),
      primaryColor: t('subtitleEditor.listTextColour'),
      formatMore: t('subtitleEditor.listFormatMore'),
      font: t('subtitleEditor.styleFont'),
      fontSize: t('subtitleEditor.styleSize'),
      outlineColor: t('subtitleEditor.styleOutlineColour'),
      showTags: t('subtitleEditor.editShowTags'),
      hint: t('subtitleEditor.editHint'),
      characters: t('subtitleEditor.editCharacters'),
      cps: t('subtitleEditor.editCps'),
    }),
    [t]
  );

  const chipLabels = useMemo(
    () => ({
      bold: t('subtitleEditor.chip.bold'),
      italic: t('subtitleEditor.chip.italic'),
      underline: t('subtitleEditor.chip.underline'),
      strikeOut: t('subtitleEditor.chip.strikeOut'),
      color: t('subtitleEditor.chip.color'),
      alpha: t('subtitleEditor.chip.alpha'),
      font: t('subtitleEditor.chip.font'),
      fontSize: t('subtitleEditor.chip.fontSize'),
      position: t('subtitleEditor.chip.position'),
      move: t('subtitleEditor.chip.move'),
      fade: t('subtitleEditor.chip.fade'),
      alignment: t('subtitleEditor.chip.alignment'),
      border: t('subtitleEditor.chip.border'),
      shadow: t('subtitleEditor.chip.shadow'),
      blur: t('subtitleEditor.chip.blur'),
      rotate: t('subtitleEditor.chip.rotate'),
      scale: t('subtitleEditor.chip.scale'),
      spacing: t('subtitleEditor.chip.spacing'),
      karaoke: t('subtitleEditor.chip.karaoke'),
      transform: t('subtitleEditor.chip.transform'),
      clip: t('subtitleEditor.chip.clip'),
      drawing: t('subtitleEditor.chip.drawing'),
      origin: t('subtitleEditor.chip.origin'),
      reset: t('subtitleEditor.chip.reset'),
      other: t('subtitleEditor.chip.other'),
      off: t('subtitleEditor.chip.off'),
      comment: t('subtitleEditor.chip.comment'),
      softBreak: t('subtitleEditor.chip.softBreak'),
      hardSpace: t('subtitleEditor.chip.hardSpace'),
    }),
    [t]
  );

  const shortcutSections = useMemo<ShortcutSection[]>(() => {
    const keyed = (group: string) =>
      allCommands
        .filter(command => command.group === group && command.shortcut)
        .map(command => ({keys: command.shortcut!, label: command.label}));
    return [
      {
        title: t('subtitleEditor.shortcutGroupEdit'),
        items: [...keyed('file'), ...keyed('edit'), ...keyed('tools')],
      },
      {
        title: t('subtitleEditor.shortcutGroupCue'),
        items: [
          ...keyed('cue'),
          {keys: 'Enter', label: t('subtitleEditor.shortcutNextLine')},
          {keys: 'Shift+Enter', label: t('subtitleEditor.shortcutLineBreak')},
          {keys: '↑ / ↓', label: t('subtitleEditor.shortcutListMove')},
          {keys: 'Delete', label: t('subtitleEditor.shortcutDelete')},
        ],
      },
      {
        title: t('subtitleEditor.shortcutGroupPlayback'),
        items: [
          {keys: 'Space / K', label: t('subtitleEditor.shortcutPlay')},
          {keys: '← / →', label: t('subtitleEditor.shortcutSeek')},
          ...keyed('playback'),
          {keys: 'Ctrl/⌘ + Wheel', label: t('subtitleEditor.shortcutZoom')},
          {keys: 'Esc', label: t('subtitleEditor.shortcutStopDrawing')},
        ],
      },
      {
        title: t('subtitleEditor.shortcutGroupHost'),
        items: allCommands
          .filter(command => command.source === 'host' && command.shortcut)
          .map(command => ({keys: command.shortcut!, label: command.label})),
      },
    ];
  }, [allCommands, t]);

  // 바뀜 · 저장됨은 저장할 곳(`onSave`)이 있을 때만 뜻이 있다.
  const statusText = readOnly
    ? t('subtitleEditor.readOnly')
    : !canSave
      ? ''
      : dirty
        ? t('subtitleEditor.unsaved')
        : savedAt
          ? t('subtitleEditor.saved')
          : '';

  return (
    // host 가 준 높이를 채운다. 스크롤은 각 패널 안에서만 생긴다. lg 미만에서는 패널을 세로로 쌓으므로 이 셸이
    // 스크롤을 맡는다.
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-y-auto bg-background text-foreground lg:overflow-hidden',
        className
      )}
      data-testid="subtitle-editor-shell"
    >
      <div
        className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2"
        data-testid="subtitle-editor-header"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">{headerStart}</div>
        <div className="flex items-center gap-1">
          {statusText && (
            <span
              className="mr-1 hidden text-xs text-muted-foreground sm:inline"
              data-testid="subtitle-status"
            >
              {statusText}
            </span>
          )}
          <Hint label={`${t('subtitleEditor.undo')} (${formatShortcut('Mod+Z')})`}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('subtitleEditor.undo')}
              onClick={() => useSubtitleEditor.temporal.getState().undo()}
              data-testid="subtitle-undo"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Hint>
          <Hint
            label={`${t('subtitleEditor.redo')} (${formatShortcut('Mod+Shift+Z')})`}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('subtitleEditor.redo')}
              onClick={() => useSubtitleEditor.temporal.getState().redo()}
              data-testid="subtitle-redo"
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Hint>
          {/* 찾기 칸: 누르면 찾기를 연다. 입력칸처럼 보여 찾기가 있다는 것을 알린다. */}
          <button
            type="button"
            className="mx-1 hidden h-8 w-44 items-center gap-2 rounded-md border bg-background px-2 text-left text-xs text-muted-foreground hover:bg-accent md:flex"
            disabled={!doc}
            onClick={() => openFind('find')}
            data-testid="subtitle-find"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">{t('subtitleEditor.commandFind')}</span>
            <kbd className="font-mono text-[10px]">{formatShortcut('Mod+F')}</kbd>
          </button>
          <Hint
            label={`${t('subtitleEditor.commandPalette')} (${formatShortcut('Mod+K')})`}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={t('subtitleEditor.commandPalette')}
              disabled={!doc}
              onClick={() => setPaletteOpen(true)}
              data-testid="subtitle-command-palette"
            >
              <CommandIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Hint>
          <ToolsMenu
            label={t('subtitleEditor.tools')}
            tools={allCommands.filter(
              command => command.source === 'editor' && command.group === 'tools'
            )}
            hostCommands={commands}
          />
          <Hint
            label={
              inspectorOpen
                ? t('subtitleEditor.inspectorHide')
                : t('subtitleEditor.inspectorShow')
            }
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden h-8 w-8 lg:inline-flex"
              aria-label={
                inspectorOpen
                  ? t('subtitleEditor.inspectorHide')
                  : t('subtitleEditor.inspectorShow')
              }
              aria-pressed={!inspectorOpen}
              disabled={!doc}
              onClick={() => setInspectorOpen(open => !open)}
              data-testid="subtitle-inspector-toggle"
            >
              {inspectorOpen ? (
                <PanelRightClose className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </Hint>
          {canSave && (
            <Button
              type="button"
              size="sm"
              className="ml-1"
              disabled={!dirty || saving}
              onClick={() => void save()}
              data-testid="subtitle-save"
            >
              <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {saving ? t('subtitleEditor.saving') : t('subtitleEditor.save')}
            </Button>
          )}
          {headerEnd}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="shrink-0 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive"
          data-testid="subtitle-editor-error"
        >
          {error}
        </p>
      )}

      {doc && (
        // 위: 목록 · 미리보기 · 속성의 세 영역. 아래: 전체 폭 타임라인. lg 미만에서는 미리보기 → 목록 → 속성 →
        // 타임라인 순으로 쌓고 셸이 스크롤한다.
        <div className="flex flex-1 flex-col lg:min-h-0">
          <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
            <div
              className="order-2 flex min-h-[24rem] flex-col border-t lg:order-1 lg:min-h-0 lg:w-[360px] lg:shrink-0 lg:border-r lg:border-t-0"
              data-testid="subtitle-editor-list"
            >
              {searchMode && (
                <FindBar
                  mode={searchMode}
                  matchCount={searchMatches.length}
                  matchPosition={matchPosition}
                  error={searchError}
                  focusKey={findFocus}
                  labels={searchLabels}
                  onModeChange={setSearchMode}
                  onClose={closeFind}
                  onOptionsChange={setSearchOptions}
                  onFindNext={findNext}
                  onSelectAll={() =>
                    setCueSelection(searchMatches.map(match => match.cueId))
                  }
                  onReplace={replaceInActive}
                  onReplaceAll={replaceEverywhere}
                />
              )}
              <CueList
                matchIds={searchMode ? matchIds : undefined}
                highlight={searchMode ? searchOptions : null}
                cues={authoredCues}
                styles={doc.styles}
                selectedIds={selectedCueIds}
                activeId={activeCueId}
                currentTime={currentTime}
                labels={listLabels}
                chipLabels={chipLabels}
                onSelect={handleSelectCue}
                onAdd={() => addCue({start: currentTime, end: currentTime + 2})}
                onInsert={insertCueRelative}
                onDuplicate={duplicateCue}
                onDelete={removeCues}
                onSetKind={setCueKind}
                onBulkPatch={bulkPatchCues}
                onShiftTimes={() => setShiftOpen(true)}
                onClearSelection={() => setCueSelection([], null)}
                onChange={patch => activeCueId && updateCue(activeCueId, patch)}
                onCommit={commitAndAdvance}
              />
            </div>

            <div
              className="order-1 flex min-h-[18rem] min-w-0 flex-1 flex-col lg:order-2 lg:min-h-0"
              data-testid="subtitle-editor-stage"
            >
              <VideoStage
                aspect={stageAspect}
                className="bg-muted/30 p-2"
                onStageElement={setStageEl}
              >
                {video && (
                  <PreviewPlayer
                    controls="none"
                    video={video}
                    assText={draftAssText ?? previewText}
                    fallbackFontUrl={fallbackFontUrl}
                    onVideoElement={handleVideoElement}
                  />
                )}
                {/* 도형 편집 중에만 포인터를 받는다 — 평소에는 플레이어 컨트롤을 가리지 않는다. */}
                <ShapeCanvas
                  tracks={canvasTracks}
                  playRes={playRes}
                  currentTime={currentTime}
                  selectedId={selectedShapeId}
                  tool={tool}
                  readOnly={tool === null && selectedShapeId === null}
                  onSelect={selectShape}
                  onCreate={(kind, points) => {
                    addShapeTrack(createShapeTrack(kind, points, currentTime));
                    setTool(null);
                  }}
                  onVertices={(trackId, points) =>
                    putShapeKeyframe(trackId, currentTime, points)
                  }
                />
                {/* 도형을 그리거나 고르는 동안에는 자막 손잡이를 숨긴다. */}
                {tool === null && selectedShapeId === null && (
                  <CueAnchors
                    cues={visibleCues}
                    styles={doc?.styles}
                    playRes={playRes}
                    selectedId={activeCueId}
                    readOnly={readOnly}
                    labels={anchorLabels}
                    onSelect={selectCue}
                    onDraft={(id, position) => {
                      const cue = visibleCues.find(item => item.id === id);
                      setAnchorDraft(
                        cue && position
                          ? {id, text: setPositionTag(cue.text, position)}
                          : null
                      );
                    }}
                    onMove={(id, position) => {
                      const cue = visibleCues.find(item => item.id === id);
                      if (cue)
                        updateCue(id, {text: setPositionTag(cue.text, position)});
                    }}
                  />
                )}
              </VideoStage>

              {/* 미리보기 아래 한 줄. 높이가 고정이라 도구를 골라도 미리보기 크기가 흔들리지 않는다. */}
              <div
                className="flex shrink-0 items-center border-t"
                data-testid="subtitle-editor-stage-bar"
              >
                <div className="flex min-h-10 w-full flex-wrap items-center gap-x-1 px-2 py-0.5">
                  <PlayerBar
                    video={videoEl}
                    currentTime={currentTime}
                    duration={timelineDuration}
                    fullscreenTarget={stageEl}
                    onPreviousCue={() => goToCue(-1)}
                    onNextCue={() => goToCue(1)}
                    onSeek={seek}
                  />
                  <span
                    className="mx-1 h-5 w-px shrink-0 bg-border"
                    aria-hidden="true"
                  />
                  <ShapeDrawMenu
                    tool={tool}
                    labels={drawLabels}
                    onToolChange={setTool}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1.5 px-2"
                    onClick={() => addCue({start: currentTime, end: currentTime + 2})}
                    data-testid="stage-add-cue"
                  >
                    <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                    {t('subtitleEditor.stageAddCue')}
                  </Button>
                  {tool && (
                    <p
                      className="ml-2 min-w-0 flex-1 basis-0 truncate text-xs text-muted-foreground"
                      data-testid="shape-hint"
                    >
                      {t('subtitleEditor.shapeHint')}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div
              className={cn(
                'order-3 flex flex-col border-t lg:w-[300px] lg:shrink-0 lg:border-l lg:border-t-0',
                !inspectorOpen && 'lg:hidden'
              )}
              data-testid="subtitle-editor-inspector"
              data-collapsed={!inspectorOpen || undefined}
            >
              <Tabs
                value={inspectorTab}
                onValueChange={value =>
                  setInspectorTab(value as 'properties' | 'styles')
                }
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="shrink-0 border-b p-1.5">
                  <TabsList className="w-full">
                    <TabsTrigger
                      value="properties"
                      data-testid="inspector-tab-properties"
                    >
                      {t('subtitleEditor.inspectorProperties')}
                    </TabsTrigger>
                    <TabsTrigger value="styles" data-testid="inspector-tab-styles">
                      {t('subtitleEditor.tabStyles')}
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent
                  value="properties"
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <Inspector className="min-h-0 flex-1">
                    {selectedShape ? (
                      <ShapeInspector
                        track={selectedShape}
                        currentTime={currentTime}
                        labels={shapeLabels}
                        onChange={patch => updateShapeTrack(selectedShape.id, patch)}
                        onPutKeyframe={() => {
                          // 범위 밖이면 가까운 끝 키프레임의 모양으로 더한다(키프레임이 하나뿐인 트랙도 늘릴 수 있다).
                          const points = keyframeShapeAt(selectedShape, currentTime);
                          if (points)
                            putShapeKeyframe(selectedShape.id, currentTime, points);
                        }}
                        onRemoveKeyframe={time =>
                          removeShapeKeyframe(selectedShape.id, time)
                        }
                        onSeek={seek}
                        onDelete={() => removeShapeTrack(selectedShape.id)}
                      />
                    ) : selectedCueIds.length > 1 ? (
                      <MultiInspector
                        count={selectedCueIds.length}
                        styles={doc.styles}
                        commonStyle={selectionSummary.style}
                        allCommented={selectionSummary.allCommented}
                        labels={multiLabels}
                        onBulkPatch={patch => bulkPatchCues(selectedCueIds, patch)}
                        onShift={(delta, target) =>
                          shiftCues(selectedCueIds, delta, target)
                        }
                        onSetKind={kind => setCueKind(selectedCueIds, kind)}
                        onDelete={() => removeCues(selectedCueIds)}
                      />
                    ) : editedCue ? (
                      <CueInspector
                        cue={editedCue}
                        styles={doc.styles}
                        currentTime={currentTime}
                        labels={cueInspectorLabels}
                        playRes={playRes}
                        onChange={patch => activeCueId && updateCue(activeCueId, patch)}
                        styleAction={
                          <Hint label={t('subtitleEditor.inspectorEditStyle')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              aria-label={t('subtitleEditor.inspectorEditStyle')}
                              onClick={() => {
                                setStyleFocus(editedCue.style);
                                setInspectorTab('styles');
                              }}
                              data-testid="cue-edit-style"
                            >
                              <Palette className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </Hint>
                        }
                      />
                    ) : (
                      <InspectorEmpty text={t('subtitleEditor.inspectorEmpty')} />
                    )}
                  </Inspector>
                </TabsContent>
                <TabsContent
                  value="styles"
                  className="min-h-0 flex-1 overflow-y-auto"
                  data-testid="styles-panel"
                >
                  <StyleEditor
                    styles={doc.styles}
                    usage={styleUsage}
                    labels={styleLabels}
                    selectedName={styleFocus}
                    onSelect={setStyleFocus}
                    onChange={upsertStyle}
                    onDelete={removeStyle}
                  />
                </TabsContent>
              </Tabs>
            </div>
          </div>

          {/* 전체 폭 타임라인. 높이가 고정이고 레인이 넘치면 그 안에서 스크롤한다. */}
          <div
            className="flex h-44 shrink-0 flex-col border-t"
            data-testid="subtitle-editor-timeline"
          >
            <SubtitleTimeline
              className="flex-1"
              cues={authoredCues}
              duration={timelineDuration}
              currentTime={currentTime}
              selectedId={activeCueId}
              labels={timelineLabels}
              onSelect={selectCue}
              onSeek={seek}
              onCommit={(id, times) => updateCue(id, times)}
              readOnly={readOnly}
              shapeTracks={shapeTracks}
              selectedShapeId={selectedShapeId}
              onSelectShape={selectShape}
              onShapeDraft={setShapeDraft}
              onMoveShapeKeyframe={moveShapeKeyframe}
              onShiftShapeTrack={shiftShapeTrack}
              onRemoveShapeKeyframe={removeShapeKeyframe}
            />
          </div>
        </div>
      )}

      {/* 문서를 다 읽기 전에는 열 것이 없다. */}
      {doc && (
        <>
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            commands={paletteCommands}
            groupLabels={commandGroups}
            labels={{
              title: t('subtitleEditor.commandPalette'),
              placeholder: t('subtitleEditor.palettePlaceholder'),
              empty: t('subtitleEditor.paletteEmpty'),
            }}
          />
          <Dialog open={rawOpen} onOpenChange={setRawOpen}>
            <DialogContent
              className="max-h-[85vh] max-w-4xl overflow-hidden"
              data-testid="raw-dialog"
            >
              <DialogHeader>
                <DialogTitle>{t('subtitleEditor.tabRaw')}</DialogTitle>
              </DialogHeader>
              <RawTextEditor
                doc={doc}
                labels={rawLabels}
                colorScheme={colorScheme}
                onApply={replaceDocument}
              />
            </DialogContent>
          </Dialog>
        </>
      )}

      <ShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
        title={t('subtitleEditor.shortcuts')}
        sections={shortcutSections}
      />

      <ShiftTimesDialog
        open={shiftOpen}
        selectionCount={selectedCueIds.length}
        labels={shiftLabels}
        onOpenChange={setShiftOpen}
        onApply={(delta, scope, field) =>
          shiftCues(
            scope === 'selected' ? selectedCueIds : authoredCues.map(cue => cue.id),
            delta,
            field
          )
        }
      />
    </div>
  );
}
