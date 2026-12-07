import {Download} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {SubtitleEditor, type SubtitleEditorCommand} from '@cvprun/subtitle';
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2';

import FileMenu from '~/chrome/FileMenu';
import {Brand} from '~/chrome/TopBar';
import type {DemoSampleSet} from '~/intake/demo-samples';
import type {Session} from '~/store/session';
import {Button} from '~/ui/button';

/**
 * 편집 화면: 라이브러리의 편집기에 지금 세션을 넘긴다. 위 띠를 따로 두지 않고 편집기의 머리 막대 한 줄에
 * 로고 · 앱 이름 · "파일" 메뉴 · 세션 이름(왼쪽)과 내보내기(오른쪽)를 넣는다. 저장할 곳이 없으므로 `onSave` 를
 * 넘기지 않는다 — Ctrl/⌘+S 는 내보내기 명령이 받는다.
 */
export default function EditorScreen({
  session,
  dark,
  pendingExport,
  commands,
  onDirtyChange,
  onAddFiles,
  onNewSubtitle,
  onPickSample,
  onExport,
}: {
  session: Session;
  dark: boolean;
  /** 내보내지 않은 변경이 있다(편집기의 바뀜). */
  pendingExport: boolean;
  commands: SubtitleEditorCommand[];
  onDirtyChange: (dirty: boolean) => void;
  onAddFiles: () => void;
  onNewSubtitle: () => void;
  onPickSample: (set: DemoSampleSet) => void;
  onExport: () => void;
}) {
  const {t} = useTranslation();
  return (
    <SubtitleEditor
      documentKey={session.key}
      video={session.video ? {src: session.video.url} : null}
      initialAss={session.ass}
      initialShapes={session.shapes}
      onDirtyChange={onDirtyChange}
      fallbackFontUrl={fontUrl}
      colorScheme={dark ? 'dark' : 'light'}
      commands={commands}
      headerStart={
        <>
          <Brand />
          <FileMenu
            onAddFiles={onAddFiles}
            onNewSubtitle={onNewSubtitle}
            onPickSample={onPickSample}
            onExport={onExport}
          />
          <div
            className="ml-1 flex min-w-0 items-baseline gap-2 border-l pl-3"
            data-testid="session-names"
          >
            <span className="truncate text-sm font-medium">{session.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {session.video ? session.video.name : t('editor.noVideo')}
            </span>
          </div>
        </>
      }
      headerEnd={
        <>
          {pendingExport && (
            <span
              className="ml-1 hidden text-xs text-amber-600 sm:inline dark:text-amber-400"
              data-testid="unexported"
            >
              {t('editor.unexported')}
            </span>
          )}
          <Button
            size="sm"
            className="ml-1"
            onClick={onExport}
            title={`${t('editor.export')} (Ctrl/⌘+S)`}
            data-testid="export"
          >
            <Download className="size-4" aria-hidden />
            {t('editor.export')}
          </Button>
        </>
      }
    />
  );
}
