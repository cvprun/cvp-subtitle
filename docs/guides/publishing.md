# 게시

## 빌드

`npm run build:lib`(`scripts/build-lib.mjs`)가 `dist-lib/` 를 만든다.

1. JS: vite lib 모드(`vite.lib.config.ts`). 진입점은 `package.json` 의 `exports` 를 따르고(`"./x"` → `src/x.ts`),
   `dependencies` · `peerDependencies` 는 묶지 않는다
2. 타입 선언: `tsc -p tsconfig.lib.json`. 선언 파일의 `@/…` 별칭을 상대 경로로 바꾸고 Node ESM 이 읽도록 `.js`
   확장자(폴더면 `/index.js`)를 붙인다
3. CSS: `style.css`(Tailwind CLI 로 컴파일, Tailwind 를 쓰지 않는 소비자용) · `theme.css`(Tailwind v4 원본,
   Tailwind 를 쓰는 소비자가 자기 CSS 에서 가져온다)
4. 글꼴: `vite.lib.config.ts` 의 `copyFonts` 가 `src/assets/fonts/`(글꼴 · `OFL.txt` · `NOTICE.md`)를
   `dist-lib/fonts/` 로 그대로 옮긴다. 라이브러리 코드는 글꼴을 가져오지 않는다 — lib 모드는 가져온 자산을 JS 에
   base64 로 넣기 때문이다. 소비자가 `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 를 주소로 가져와
   `fallbackFontUrl` 에 넘긴다(`docs/guides/api.md` "글꼴")

jassub 는 `dependencies` 라 묶지 않는다. 워커 · wasm 은 소비자의 번들러가 jassub 패키지에서 낸다(jassub 가
`new URL(…, import.meta.url)` 로 가리킨다). 편집기는 jassub 를 늦게 가져오므로(`import('jassub')`) 자막을 그릴 때
받는다.

## 점검

`npm run pack:check`(`scripts/pack-check.mjs`)는 라이브러리를 새로 빌드한 뒤 아래를 본다.

| 단계            | 내용                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| publint         | `--strict`. 경고도 실패다                                                                                  |
| attw            | `--profile esm-only`. CSS · 글꼴 · `package.json` 진입점은 뺀다                                            |
| tarball 목록    | `dist-lib/**` · `package.json` · `README*.md` · `LICENSE` 만 있다. 글꼴의 `OFL.txt` · `NOTICE.md` 도 든다  |
| 가져오기        | `dist-lib` 의 JS 가 가져오는 패키지가 모두 `dependencies` · `peerDependencies` 에 있다. `node:` 는 안 된다 |
| 스모크          | tarball 을 최소 프로젝트에 풀어 `tsc` 와 `vite build`(React 플러그인)를 경고 없이 돌린다                   |
| 브라우저 스모크 | 아래                                                                                                       |

### 브라우저 스모크

`scripts/pack-smoke-browser.mjs` 가 tarball 을 설치한 폴더에서 `SubtitleOverlay` 를 쓰는 페이지(시험 영상
`e2e-tests/files/clip.webm` + 짧은 한글 ASS + 패키지의 폴백 글꼴)를 소비자처럼 `vite build` 하고(React 플러그인,
의존성은 패키지마다 덩어리), 데모와 같은 CSP(`public/_headers`)로 띄워 헤드리스 Chromium(포트 48963)에서 본다.

- jassub 의 워커가 뜨고, 재생하면 자막 캔버스에 투명하지 않은 점이 생긴다(캔버스의 제어권이 워커에 있어 2D 캔버스에
  옮겨 그려 센다)
- 폴백 글꼴을 받는다(응답 200). ASS 가 지정한 글꼴(`Not A Real Font`)은 없으므로 폴백 글꼴로 그린다
- 응답 오류(4xx · 5xx) · 콘솔 오류 · 페이지 오류 · CSP 위반 · 워커의 `error` · 오버레이의 `onError` 가 0 이다

소비자의 번들러가 jassub 의 워커 · wasm 을 제대로 내는지, CSP 가 그것을 막지 않는지를 게시 전에 보는 단계다. 방식은
[cvp-labeling-3d](https://github.com/cvprun/cvp-labeling-3d) 의 같은 이름 스크립트를 본떴다.

## 의존성

`@radix-ui/*` 는 한꺼번에 올린다(`./npm update` 뒤에 `package.json` 의 `@radix-ui/*` 를 모두 적는다). Radix 는 열린
층(메뉴 · 대화상자 · 선택 목록 · 말풍선)과 포커스 가두기를 모듈 전역 목록으로 세고, 패키지마다 내부 패키지
(`react-dismissable-layer` · `react-focus-scope` · `react-focus-guards`)를 정확한 버전으로 가리킨다. 일부만 올리면
올린 쪽과 남은 쪽이 서로 다른 내부 버전을 요구해 npm 이 사본을 패키지마다 따로 설치하고, 목록이 사본 수만큼
갈린다. 그러면 층이 서로를 보지 못해 아래처럼 어긋난다.

- 메뉴가 열린 채 대화상자가 열리면(큐의 오른쪽 버튼 메뉴의 "시간 이동", 메뉴를 연 채 누른 단축키) 대화상자를 닫은 뒤
  `body` 에 `pointer-events: none` 이 남아 페이지 전체가 눌리지 않는다. 대화상자 쪽 사본이 `none` 을 원래 값으로
  기억했다가 닫힐 때 되돌린다
- 말풍선이 보이는 채로 연 대화상자가 첫 `Escape` 에 닫히지 않는다. 말풍선 쪽 사본이 자기가 맨 위 층이라고 보고
  `Escape` 를 먼저 받는다

`src/dependencies.test.ts` 가 잠금 파일에서 `@radix-ui/*` 가 패키지마다 한 벌인지 본다. 증상은
`src/SubtitleEditor.test.tsx` 의 "SubtitleEditor layers" 와 E2E(`e2e-tests/subtitle.spec.ts` 의 20 · 21)가 본다.

이 패키지를 쓰는 앱도 Radix 를 쓰면 내부 패키지가 한 벌인지 본다(`npm ls @radix-ui/react-dismissable-layer`). 여러
벌이면 위 증상이 앱에서 난다. 앱의 `@radix-ui/*` 를 한꺼번에 올려 맞춘다.

## 게시

1. `package.json` 의 `version` 을 올리고 커밋한다
2. 같은 이름의 태그를 민다: `git tag 0.1.0 && git push origin 0.1.0`(`v` 를 붙이지 않는다)
3. `.github/workflows/publish.yml` 이 태그와 `version` 이 같은지 보고, CI 와 같은 점검을 돈 뒤 `npm publish` 한다

인증은 npm 의 Trusted Publishing(OIDC)이다. 저장소에 npm 토큰 비밀을 두지 않는다. npm 의 패키지 설정에서 이 저장소와
`publish.yml` 을 Trusted Publisher 로 등록해야 한다. 패키지가 아직 없어 등록할 수 없으면 첫 버전만 로컬에서
`npm publish --access public` 으로 내고 등록한 뒤 다음 버전부터 태그로 낸다. `publishConfig.provenance` 가 켜져 있어
워크플로가 낸 버전에는 출처 증명이 붙는다.

## 라이선스

| 무엇                                    | 라이선스                                   |
| --------------------------------------- | ------------------------------------------ |
| 코드                                    | MIT(`LICENSE`)                             |
| 폴백 글꼴(`src/assets/fonts/`)          | SIL OFL 1.1(`OFL.txt`, 출처는 `NOTICE.md`) |
| 데모 견본(`public/samples/`, 패키지 밖) | 묶음마다 `public/samples/LICENSES.md`      |
