import {useCallback, useState} from 'react';

import CodeMirror from '@uiw/react-codemirror';

import {useColorScheme, type ColorScheme} from '@/hooks/useColorScheme';
import {errorMessage} from '@/lib/errors';
import {parseAssDocument, serializeAssDocument} from '@/lib/document';
import type {AssDocument} from '@/lib/document';
import {Button} from '@/ui/button';

export interface RawTextEditorLabels {
  apply: string;
  revert: string;
  hint: string;
  parseError: string;
  dirty: string;
}

const DEFAULT_LABELS: RawTextEditorLabels = {
  apply: 'Apply',
  revert: 'Revert',
  hint: 'Edit the .ass source directly. Apply to bring the changes back into the editor.',
  parseError: 'This document could not be parsed:',
  dirty: 'Unapplied source edits',
};

export interface RawTextEditorProps {
  doc: AssDocument;
  labels?: Partial<RawTextEditorLabels>;
  readOnly?: boolean;
  height?: string;
  /** 편집기의 밝기. 없으면 `<html>` 의 `dark` · `light` 클래스와 OS 설정을 따른다. */
  colorScheme?: ColorScheme;
  /** 파싱에 성공했을 때만 호출된다. */
  onApply?: (doc: AssDocument) => void;
}

/**
 * .ass 원문을 직접 고치는 안전판 탭.
 *
 * 구조 편집기가 다루지 못하는 태그·섹션을 손보거나 파일을 통째로 교체할 때 쓴다.
 * 문서 모델과는 "적용" 버튼에서만 만나므로, 타이핑 도중의 불완전한 상태가 미리보기나
 * 큐 목록으로 새지 않는다.
 */
export default function RawTextEditor({
  doc,
  labels,
  readOnly = false,
  height = '50vh',
  colorScheme,
  onApply,
}: RawTextEditorProps) {
  const t = {...DEFAULT_LABELS, ...labels};
  // CodeMirror 는 'system' 을 모른다 — host 가 준 값이나 문서의 테마를 light · dark 로 푼다.
  const effectiveTheme = useColorScheme(colorScheme);
  const serialized = serializeAssDocument(doc);

  const [draft, setDraft] = useState(serialized);
  const [baseline, setBaseline] = useState(serialized);
  const [error, setError] = useState<string | null>(null);

  // 다른 곳(큐 목록·타임라인)에서 문서가 바뀌면 원문도 따라간다. 단, 여기서 이미
  // 고치고 있던 내용이 있으면 덮어쓰지 않는다. effect 가 아니라 렌더 중에 맞추는
  // 것이 React 권장 방식이다 — 한 번 더 그리기 전에 값이 정리된다.
  if (serialized !== baseline) {
    setBaseline(serialized);
    setDraft(current => (current === baseline ? serialized : current));
  }

  const apply = useCallback(() => {
    try {
      const parsed = parseAssDocument(draft);
      setError(null);
      onApply?.(parsed);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [draft, onApply]);

  const dirty = draft !== baseline;

  return (
    <div className="flex h-full flex-col" data-testid="raw-text-editor">
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <Button
          type="button"
          size="sm"
          disabled={readOnly || !dirty}
          onClick={apply}
          data-testid="raw-apply"
        >
          {t.apply}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!dirty}
          onClick={() => {
            setDraft(baseline);
            setError(null);
          }}
          data-testid="raw-revert"
        >
          {t.revert}
        </Button>
        {dirty && (
          <span className="text-xs text-amber-600" data-testid="raw-dirty">
            {t.dirty}
          </span>
        )}
        <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
          {t.hint}
        </span>
      </div>

      {error && (
        <p
          className="border-b bg-destructive/10 p-2 text-xs text-destructive"
          data-testid="raw-error"
        >
          {t.parseError} {error}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        <CodeMirror
          value={draft}
          onChange={setDraft}
          editable={!readOnly}
          theme={effectiveTheme === 'dark' ? 'dark' : 'light'}
          height={height}
        />
      </div>
    </div>
  );
}
