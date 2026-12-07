import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useTranslation} from 'react-i18next';
import {toast, Toaster} from 'sonner';

import {
  currentAssText,
  currentShapesText,
  useSubtitleEditor,
  type SubtitleEditorCommand,
} from '@cvprun/subtitle';
import {createEmptyAssText, toSidecar} from '@cvprun/subtitle/core';

import ConfirmDialog from '~/chrome/ConfirmDialog';
import {downloadJson, downloadText} from '~/chrome/download';
import DropOverlay from '~/chrome/DropOverlay';
import EmptyState from '~/chrome/EmptyState';
import {setTheme, THEMES, useIsDark, useTheme} from '~/chrome/theme';
import TopBar, {REPOSITORY_URL} from '~/chrome/TopBar';
import {LANGUAGE_LABELS, SUPPORTED_LANGUAGES} from '~/i18n';
import {useFileDrop} from '~/chrome/useFileDrop';
import {useLeaveGuard} from '~/chrome/useLeaveGuard';
import {fetchSampleSet, type DemoSampleSet} from '~/intake/demo-samples';
import type {IngestResult} from '~/intake/ingest';
import {DEMO_SAMPLES} from '~/intake/samples';
import {openSubtitle, sessionStore, setVideo, useSession} from '~/store/session';

type T = ReturnType<typeof useTranslation>['t'];

// 편집기(jassub · CodeMirror · Konva)와 파일 읽기는 처음 쓸 때 읽는다.
const EditorScreen = lazy(() => import('~/EditorScreen'));
const loadIngest = () => import('~/intake/ingest');

/** 파일 고르기 창이 보여 주는 형식. 놓기는 형식을 가리지 않고 받은 뒤 모르는 것을 알린다. */
const ACCEPT = 'video/*,.ass,.ssa,.srt,.vtt,.json';

/** 새 자막의 처음 글자. */
const emptyAss = () => createEmptyAssText();

/** 확인을 기다리는 일. */
type Pending =
  {kind: 'open'; subtitle: NonNullable<IngestResult['subtitle']>} | {kind: 'new'};

/** 받지 못한 파일을 토스트로 알린다. */
function announceSkipped(result: IngestResult, t: T) {
  if (result.skipped.length === 0) return;
  const files = result.skipped
    .map(s => `${s.file} (${t(`intake.reason.${s.reason}`)})`)
    .join(', ');
  toast.error(t('intake.skipped', {count: result.skipped.length, files}));
}

/** 데모 앱: 동영상과 자막 파일을 놓으면 브라우저 메모리에서 편집한다(docs/guides/demo-app.md). */
export default function App() {
  const {t, i18n} = useTranslation();
  const session = useSession();
  const dark = useIsDark();
  const theme = useTheme();
  const [editorDirty, setEditorDirty] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const addFiles = useCallback(() => fileInput.current?.click(), []);

  // 내보내지 않은 변경 = 편집기의 바뀜. 내보내면 편집기가 그때의 글을 저장한 것으로 표시한다.
  const pendingExport = editorDirty;
  useLeaveGuard(pendingExport);

  // 자막을 버리는 일은 내보내지 않은 변경이 있을 때만 묻는다. 파일 받기(비동기)가 끝난 때의 값을 읽는다.
  const pendingExportRef = useRef(pendingExport);
  useEffect(() => {
    pendingExportRef.current = pendingExport;
  }, [pendingExport]);

  const run = useCallback(
    (action: Pending) => {
      if (action.kind === 'new') {
        openSubtitle(sessionStore, {name: 'subtitle', ass: emptyAss()});
        return;
      }
      const {subtitle} = action;
      openSubtitle(sessionStore, subtitle);
      toast.success(
        t(subtitle.format === 'ass' ? 'intake.opened' : 'intake.converted', {
          name: subtitle.name,
          format: subtitle.format.toUpperCase(),
        })
      );
      if (subtitle.shapes.length > 0) {
        toast.success(t('intake.shapes', {count: subtitle.shapes.length}));
      }
    },
    [t]
  );
  const ask = useCallback(
    (action: Pending) => {
      if (pendingExportRef.current) setPending(action);
      else run(action);
    },
    [run]
  );

  const ingest = useCallback(
    (files: File[]) =>
      loadIngest()
        .then(({ingestFiles}) => ingestFiles(files))
        .then(result => {
          // 자막이 없을 때는 자막을 먼저 연다 — 동영상을 먼저 넣으면 빈 자막이 생겼다가 바로 바뀐다.
          if (result.subtitle && !sessionStore.getState().session) {
            run({kind: 'open', subtitle: result.subtitle});
          } else if (result.subtitle) {
            ask({kind: 'open', subtitle: result.subtitle});
          }
          // 동영상을 바꾸는 것은 묻지 않는다(자막은 그대로다).
          if (result.video) {
            setVideo(
              sessionStore,
              {file: result.video, name: result.video.name},
              emptyAss
            );
          }
          announceSkipped(result, t);
          if (!result.video && !result.subtitle && result.skipped.length === 0) {
            toast.message(t('intake.nothing'));
          }
        }),
    [ask, run, t]
  );
  const onFiles = useCallback((files: File[]) => void ingest(files), [ingest]);
  const {dragging} = useFileDrop(onFiles);
  const pickSample = useCallback(
    (set: DemoSampleSet) =>
      fetchSampleSet(set)
        .then(ingest)
        .catch(() => {
          toast.error(t('demoSamples.failed', {name: set.name}));
        }),
    [ingest, t]
  );

  /** 지금 편집기의 글을 `<이름>.ass`(도형이 있으면 `<이름>.shapes.json` 도)로 내려받고 바뀜 표시를 지운다. */
  const exportFiles = useCallback(() => {
    const current = sessionStore.getState().session;
    const editor = useSubtitleEditor.getState();
    if (!current || !editor.doc) return;
    const ass = currentAssText(editor);
    const shapes = editor.shapeTracks;
    editor.markSaved(ass, currentShapesText(editor));

    const files = [`${current.name}.ass`];
    downloadText(files[0], ass);
    const sidecar = toSidecar(shapes);
    if (sidecar) {
      files.push(`${current.name}.shapes.json`);
      // 한꺼번에 내려받으면 브라우저가 둘째 파일을 막을 수 있다. 차례로 내려받는다.
      setTimeout(() => downloadJson(files[1], sidecar), 300);
    }
    toast.success(t('export.done', {files: files.join(', ')}));
  }, [t]);

  const newSubtitle = useCallback(() => ask({kind: 'new'}), [ask]);

  /** 편집기의 "도구" 메뉴와 단축키에 넣는 데모의 명령. Ctrl/⌘+S 는 편집기가 저장하지 않으므로 내보내기가 받는다. */
  const commands = useMemo<SubtitleEditorCommand[]>(
    () => [
      {
        id: 'export',
        label: t('editor.export'),
        group: t('commands.file'),
        shortcut: 'Mod+S',
        run: exportFiles,
      },
      {
        id: 'add-files',
        label: t('topbar.addFiles'),
        group: t('commands.file'),
        shortcut: 'Mod+O',
        run: addFiles,
      },
      {
        id: 'new-subtitle',
        label: t('topbar.newSubtitle'),
        group: t('commands.file'),
        run: newSubtitle,
      },
      ...DEMO_SAMPLES.map(set => ({
        id: `sample-${set.id}`,
        label: t('commands.openSample', {name: set.name}),
        group: t('commands.file'),
        run: () => void pickSample(set),
      })),
      ...SUPPORTED_LANGUAGES.map(lng => ({
        id: `language-${lng}`,
        label: `${t('topbar.language')}: ${LANGUAGE_LABELS[lng]}`,
        group: t('commands.view'),
        disabled: i18n.resolvedLanguage === lng,
        run: () => void i18n.changeLanguage(lng),
      })),
      ...THEMES.map(value => ({
        id: `theme-${value}`,
        label: `${t('topbar.theme')}: ${t(`theme.${value}`)}`,
        group: t('commands.view'),
        disabled: theme === value,
        run: () => setTheme(value),
      })),
      {
        id: 'repository',
        label: t('app.repository'),
        group: t('commands.help'),
        run: () => void window.open(REPOSITORY_URL, '_blank', 'noopener,noreferrer'),
      },
    ],
    [t, i18n, theme, exportFiles, addFiles, newSubtitle, pickSample]
  );

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      {/* 편집 화면은 위 띠를 따로 두지 않는다 — 편집기의 머리 막대 한 줄에 합친다. */}
      {!session && (
        <TopBar
          onAddFiles={addFiles}
          onNewSubtitle={newSubtitle}
          onPickSample={set => void pickSample(set)}
        />
      )}
      <main className="flex min-h-0 flex-1 flex-col">
        {session ? (
          <Suspense fallback={null}>
            <EditorScreen
              session={session}
              dark={dark}
              pendingExport={pendingExport}
              commands={commands}
              onDirtyChange={setEditorDirty}
              onAddFiles={addFiles}
              onNewSubtitle={newSubtitle}
              onPickSample={set => void pickSample(set)}
              onExport={exportFiles}
            />
          </Suspense>
        ) : (
          <EmptyState onAddFiles={addFiles} onPickSample={pickSample} />
        )}
      </main>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        accept={ACCEPT}
        onChange={e => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      {dragging && <DropOverlay />}
      <ConfirmDialog
        open={pending !== null}
        title={t(pending?.kind === 'new' ? 'confirm.newTitle' : 'confirm.openTitle')}
        description={t('confirm.description')}
        confirmLabel={t('confirm.discard')}
        onOpenChange={open => {
          if (!open) setPending(null);
        }}
        onConfirm={() => {
          if (pending) run(pending);
        }}
      />
      <Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" richColors />
    </div>
  );
}
