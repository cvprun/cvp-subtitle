import {Download} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {SubtitleEditor, type SubtitleEditorSavePayload} from '@cvprun/subtitle';
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2';

import type {Session} from '~/store/session';
import {Button} from '~/ui/button';

/** 편집 화면: 라이브러리의 편집기에 지금 세션을 넘기고, 머리 막대 끝에 내보내기 단추를 둔다. */
export default function EditorScreen({
  session,
  dark,
  pendingExport,
  onSave,
  onDirtyChange,
  onExport,
}: {
  session: Session;
  dark: boolean;
  /** 내보내지 않은 변경이 있다(편집기의 저장하지 않은 변경 포함). */
  pendingExport: boolean;
  onSave: (payload: SubtitleEditorSavePayload) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onExport: () => void;
}) {
  const {t} = useTranslation();
  return (
    <SubtitleEditor
      documentKey={session.key}
      video={session.video ? {src: session.video.url} : null}
      initialAss={session.ass}
      initialShapes={session.shapes}
      onSave={onSave}
      onDirtyChange={onDirtyChange}
      fallbackFontUrl={fontUrl}
      colorScheme={dark ? 'dark' : 'light'}
      headerStart={
        <div className="flex min-w-0 items-baseline gap-2" data-testid="session-names">
          <span className="truncate text-sm font-medium">{session.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {session.video ? session.video.name : t('editor.noVideo')}
          </span>
        </div>
      }
      headerEnd={
        <>
          {pendingExport && (
            <span
              className="hidden text-xs text-amber-600 sm:inline dark:text-amber-400"
              data-testid="unexported"
            >
              {t('editor.unexported')}
            </span>
          )}
          <Button size="sm" variant="outline" onClick={onExport} data-testid="export">
            <Download className="size-4" aria-hidden />
            {t('editor.export')}
          </Button>
        </>
      }
    />
  );
}
