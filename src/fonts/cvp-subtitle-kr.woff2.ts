/**
 * 개발 서버 · 시험 · Storybook · 데모 빌드에서 `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 를 받는 얇은 모듈.
 *
 * 공통 별칭(`scripts/package-info.mjs`)은 `@cvprun/subtitle/<경로>` 를 `src/<경로>.ts` 로 잇는다. 그래서 글꼴의
 * 공개 경로가 이 파일로 오고, 이 파일이 실제 글꼴의 주소를 내보낸다. npm 패키지에서는 같은 경로가
 * `dist-lib/fonts/cvp-subtitle-kr.woff2` 파일 자체이고, Vite 같은 번들러가 기본 가져오기를 주소로 바꾼다
 * (docs/guides/api.md "폴백 글꼴").
 *
 * `import … from '…?url'` 대신 `import.meta.glob` 을 쓴다. 라이브러리 빌드의 타입 선언(`dist-lib/fonts/…d.ts`)에
 * 가져오기가 남지 않고 `string` 하나만 남는다.
 */
const urls = import.meta.glob<string>('@/assets/fonts/cvp-subtitle-kr.woff2', {
  query: '?url',
  import: 'default',
  eager: true,
});

const url: string = Object.values(urls)[0];

export default url;
