import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

/**
 * 설치 트리 시험. Radix 패키지는 저마다 한 벌만 설치되어야 한다(docs/guides/publishing.md 의 "의존성").
 *
 * Radix 는 열린 층(메뉴 · 대화상자 · 선택 목록)과 포커스 가두기를 모듈 전역 목록으로 센다
 * (`react-dismissable-layer` · `react-focus-scope` · `react-focus-guards`). 같은 패키지가 두 벌 설치되면 목록도
 * 둘이 되어 메뉴와 대화상자가 서로를 보지 못한다. 그러면 메뉴에서 연 대화상자를 닫은 뒤 body 에
 * `pointer-events: none` 이 남아 페이지 전체가 눌리지 않고, 대화상자 안의 선택 목록에서 누른 `Escape` 가
 * 대화상자까지 닫는다.
 *
 * Radix 패키지는 내부 패키지를 정확한 버전으로 가리킨다. 그래서 일부만 올리면 올린 쪽과 남은 쪽이 서로 다른
 * 내부 버전을 요구하고, npm 이 그 사본을 패키지마다 따로 설치한다. 이 시험이 실패하면 `@radix-ui/*` 를
 * 한꺼번에 올린다.
 */
const LOCK = JSON.parse(
  readFileSync(join(__dirname, '..', 'package-lock.json'), 'utf8')
) as {packages: Record<string, {version: string}>};

/** 잠금 파일의 설치 경로를 패키지 이름별로 모은다. `a/node_modules/b` 는 `b` 의 사본이다. */
function installedCopies(scope: string): Map<string, string[]> {
  const marker = 'node_modules/';
  const copies = new Map<string, string[]>();
  for (const [path, entry] of Object.entries(LOCK.packages)) {
    const at = path.lastIndexOf(marker);
    const name = at === -1 ? '' : path.slice(at + marker.length);
    if (name.startsWith(scope)) {
      copies.set(name, [...(copies.get(name) ?? []), `${path}@${entry.version}`]);
    }
  }
  return copies;
}

describe('Radix 설치', () => {
  const copies = installedCopies('@radix-ui/');

  it('잠금 파일에서 Radix 패키지를 찾는다', () => {
    expect(copies.has('@radix-ui/react-dismissable-layer')).toBe(true);
  });

  it('패키지마다 한 벌만 설치된다', () => {
    const duplicated = [...copies]
      .filter(([, paths]) => paths.length > 1)
      .map(([name, paths]) => `${name}: ${paths.join(' · ')}`);

    expect(duplicated).toEqual([]);
  });
});
