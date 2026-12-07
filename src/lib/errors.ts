/**
 * 알 수 없는 throw 값을 화면에 표시할 한 줄로 만든다.
 *
 * 있는 그대로의 `String(error)` 를 쓰면 안 되는 이유가 이 함수의 존재 이유다. `{message}` · `{error}` 꼴의 오류는
 * `Error` 의 인스턴스가 **아니라** 평범한 객체다. 그래서 흔한 `err instanceof Error ? err.message : String(err)` 는
 * 보낸 쪽의 사유를 통째로 버리고 화면에 `[object Object]` 를 남긴다.
 *
 * 값이 무엇이든 사람이 읽을 수 있는 문자열을 돌려준다. 아무것도 건질 수 없을 때만 `fallback` 이다.
 * (videos.cvp.run 의 `lib/errors.ts` 에서 서버 오류(`ApiError`) 갈래를 뺀 것이다.)
 */
export function errorMessage(error: unknown, fallback = 'Unknown error'): string {
  return extract(error) ?? fallback;
}

/** 건질 수 있는 문자열을 찾는다. 없으면 null. */
function extract(error: unknown): string | null {
  if (typeof error === 'string') {
    return nonEmpty(error);
  }

  if (error instanceof Error) {
    // 메시지 없이 던져진 Error 도 있다 (`new Error()`).
    return nonEmpty(error.message);
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    // message: Error 유사 객체, error: JSON 오류 본문({error: 'invalid_token'}), details/hint: 세부만 준 경우
    for (const key of ['message', 'error', 'details', 'hint'] as const) {
      const value = record[key];
      if (typeof value === 'string') {
        const text = nonEmpty(value);
        if (text) {
          return text;
        }
      }
    }
    return null;
  }

  // number·boolean 처럼 문자열로 만들어도 뜻이 남는 값.
  if (error !== null && error !== undefined) {
    return nonEmpty(String(error));
  }

  return null;
}

function nonEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
