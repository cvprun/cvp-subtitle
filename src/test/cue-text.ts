import {EditorView} from '@codemirror/view';
import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {editorOffset, fromEditorText} from '@/lib/tags';

/** 칩 편집기(`cue-text-editor`)의 CodeMirror 보기. */
export function cueTextView(el: HTMLElement = screen.getByTestId('cue-text-editor')) {
  const view = EditorView.findFromDOM(el);
  if (!view) throw new Error('no cue text editor');
  return view;
}

/** 칩 편집기의 값(원문). */
export function cueTextValue(el?: HTMLElement): string {
  return fromEditorText(cueTextView(el).state.doc.toString());
}

/** 칩 편집기의 끝에 글을 친다(`<textarea>` 에 `userEvent.type` 을 쓴 것과 같다). */
export async function typeCueText(el: HTMLElement, text: string) {
  const view = cueTextView(el);
  view.focus();
  view.dispatch({selection: {anchor: view.state.doc.length}});
  await userEvent.type(el, text, {skipClick: true});
}

/** 칩 편집기의 선택을 원문 자리로 놓고 초점을 준다(`setSelectionRange` 와 같다). */
export function selectCueText(start: number, end = start, el?: HTMLElement) {
  const view = cueTextView(el);
  const raw = fromEditorText(view.state.doc.toString());
  view.focus();
  view.dispatch({
    selection: {anchor: editorOffset(raw, start), head: editorOffset(raw, end)},
  });
}
