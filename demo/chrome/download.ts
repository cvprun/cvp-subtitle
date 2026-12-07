/** 글자를 파일로 내려받는다. */
export function downloadText(fileName: string, text: string, type = 'text/plain') {
  const blob = new Blob([text], {type: `${type};charset=utf-8`});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  // 내려받기가 시작된 뒤에 주소를 놓는다.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** JSON 을 파일로 내려받는다. */
export function downloadJson(fileName: string, data: unknown) {
  downloadText(fileName, `${JSON.stringify(data, null, 2)}\n`, 'application/json');
}
