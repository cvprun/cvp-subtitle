# 데모 앱

`demo/` 는 라이브러리를 쓰는 서버 없는 정적 웹 앱이다. 동영상과 자막 파일을 끌어다 놓으면 브라우저 메모리에서
편집하고, 결과는 `.ass`(+ `.shapes.json`)로 내려받는다. 새로 고치면 작업이 사라진다.

## 구조

| 자리                    | 내용                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `demo/App.tsx`          | 화면 하나(라우터 없음). 빈 화면(위 띠) 또는 편집기 · 바꾸기 확인 · 놓기 덮개 · 토스트를 조립하고 편집기에 넘길 명령을 만든다   |
| `demo/EditorScreen.tsx` | 편집 화면. 라이브러리의 `SubtitleEditor` 에 지금 세션 · 머리 막대 · 명령을 넘긴다. 처음 자막을 열 때 늦게 읽는다(`React.lazy`) |
| `demo/store/`           | 세션 스토어(`session.ts`): 자막 이름 · 동영상(object URL) · 연 자막(편집기의 처음 값)                                          |
| `demo/intake/`          | 놓은 파일 가르기(`ingest.ts`) · 데모 견본(`samples.ts` · `demo-samples.ts`)                                                    |
| `demo/chrome/`          | 위 띠(빈 화면) · "파일" 메뉴(편집 화면) · 견본 카드 · 빈 화면 · 놓기 · 내려받기 · 확인 대화상자 · 떠나기 확인                  |
| `demo/ui/`              | 단추 · 대화상자 · 입력 칸 · 선택 상자 · 드롭다운 메뉴(라이브러리의 `ui/` 는 공개 진입점이 아니라 데모가 사본을 둔다)           |
| `demo/i18n/`            | 데모 문구(`demo` 네임스페이스, ko · en)와 편집기 문구 묶음(`subtitleI18n`) 등록                                                |

## 흐름

1. 파일을 놓거나(창 어디든) "파일 열기"(빈 화면의 위 띠, 편집 화면의 "파일" 메뉴, Ctrl/⌘+O)로 고른다
2. `ingest.ts` 가 파일을 가른다: 동영상(`video/*` 또는 확장자) · 자막(`.ass` · `.ssa` · `.srt` · `.vtt`) · 도형 파일
   (`.shapes.json`). 자막은 `core` 의 `detectSubtitleFormat` · `convertToAss` 로 ASS 로 바꾸고, 도형 파일은 같은 이름의
   자막(없으면 함께 놓은 하나뿐인 자막)에 붙인다. 읽지 못한 파일 · 짝이 없는 도형 파일 · 둘째 자막은 건너뛰고
   토스트로 알린다
3. 동영상만 놓으면 빈 자막(`createEmptyAssText`)으로 시작하고, 자막만 놓으면 동영상 없이 편집한다. 동영상을 바꾸는
   것은 묻지 않는다(자막은 그대로다). 내보내지 않은 변경이 있을 때 새 자막 · 다른 자막 열기는 먼저 묻는다
4. 데모는 저장할 곳이 없어 편집기에 `onSave` 를 넘기지 않는다(저장 단추가 없다). 고치면 편집기의 바뀜이 켜지고, 그것이
   곧 머리 막대 끝의 "내보내지 않은 변경" 이다
5. "내보내기"(단추 · "파일" 메뉴 · Ctrl/⌘+S)는 편집 중인 글로 `<이름>.ass` 와, 도형이 있으면 `<이름>.shapes.json` 을
   내려받고 편집기에 그 글을 저장한 것으로 표시한다(`markSaved`). 둘을 동영상과 함께 다시 놓으면 이어서 고친다
6. 내보내지 않은 변경이 있는 동안 탭을 닫거나 새로 고치면 브라우저가 묻는다

세션의 키(`documentKey`)는 자막을 열 때만 바뀐다. 동영상을 바꿔도 편집기를 다시 만들지 않아 되돌리기 기록이 남는다.

## 위 띠

빈 화면에서만 위 띠를 그린다. 왼쪽의 CVP 로고는 <https://www.cvp.run> 을 새 탭으로 연다(데모의 작업을 잃지 않게).
로고 · 언어 · 테마 선택 상자 · 저장소 링크는 뼈대([cvp-labeling-timeseries](https://github.com/cvprun/cvp-labeling-timeseries))와
같다. 견본 메뉴는 고른 뒤 값을 두지 않아 같은 견본을 다시 고를 수 있다.

탭 아이콘(`public/favicon.svg`)은 app.cvp.run 의 `favicon.svg` 에 이 라이브러리의 배지(노란색 바탕의 자막 화면)를
얹은 것이다. 배지의 색과 그림은 `cvp-*` 라이브러리마다 달라 데모를 여럿 열어도 탭에서 구분된다.

편집 화면에서는 위 띠 대신 편집기의 머리 막대 한 줄을 쓴다: 왼쪽(`headerStart`)에 로고 · 앱 이름 · "파일" 메뉴(파일 열기 ·
새 자막 · 견본 · 내보내기) · 세션 이름, 오른쪽(`headerEnd`)에 "내보내지 않은 변경" 과 내보내기 단추. 언어 · 테마 · 저장소는
편집기의 "도구" 메뉴에 명령(`commands`)으로 넣는다. 명령은 파일(내보내기 Ctrl/⌘+S · 파일 열기 Ctrl/⌘+O · 새 자막 · 견본
열기) · 보기(언어 · 테마) · 도움말(저장소) 묶음이다.

## 데모 견본

아무것도 열지 않았으면 빈 화면이 "견본으로 시작하기" 카드를 보인다. 위 띠의 견본 메뉴와 편집 화면의 "파일 → 견본" 도
같은 묶음이다. 고르면
`public/samples/` 의 파일을 같은 출처에서 받아(`fetch`) `File` 로 만든 뒤 놓은 파일과 같은 길(`ingestFiles`)로
넣는다. 그래서 CSP 는 `connect-src 'self'` 로 충분하다. 받는 동안 카드가 돌고 다른 카드는 막히며, 받지 못하면
토스트로 알린다.

| 묶음               | 파일                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `testPattern`(ASS) | `test-pattern.webm`(시험 패턴 10초) · `test-pattern.ass`(스타일 셋 · 태그 · 한글) · `test-pattern.shapes.json`(사각형 트랙 하나) |
| `fromSrt`(SRT)     | 같은 영상 · `from-srt.srt`(편집기가 ASS 로 바꿔 연다)                                                                            |

영상과 카드 그림은 `scripts/video-samples.mjs` 가 ffmpeg 로 만든다(VP9 — 주요 브라우저와 Playwright 의 Chromium 이
푼다. 다시 만들어도 같은 파일이다). 자막과 도형 파일은 손으로 썼고, 견본 ASS 의 도형 줄은 도형 파일을 구운 것이다.
모두 CC0 1.0 이다(`public/samples/LICENSES.md`). `demo/intake/samples.test.ts` 가 목록의 파일이 있고 크기 합이 맞는지,
모두 합쳐 4 MB 아래인지, 견본 ASS 의 구운 줄이 도형 파일과 맞는지 본다. 라이브러리 빌드는 `public/` 을 옮기지
않으므로(`copyPublicDir: false`) npm 패키지에는 들어가지 않는다.

받기(`demo/intake/demo-samples.ts`)와 카드(`demo/chrome/SamplePicker.tsx`)는 뼈대의 파일에서 라벨 파일 갈래를 뺀 것이다.

## 경계

| 자리         | 가져올 수 있는 것                                                       |
| ------------ | ----------------------------------------------------------------------- |
| `src/`       | `@/…`(자기 `src/`)와 npm 패키지                                         |
| `demo/`      | `~/…`(자기 `demo/`) · `@cvprun/subtitle` 과 그 공개 진입점 · npm 패키지 |
| `e2e-tests/` | Playwright 와 Node 내장 모듈                                            |

ESLint `no-restricted-imports` 가 편집 중에 알리고, `src/boundary.test.ts` 가 동적 `import()` · `new URL()` ·
`vi.mock()` 의 경로까지 본다. 데모는 패키지 이름으로만 라이브러리를 가져오므로 공개 진입점에 없는 것은 쓰지
못한다. 개발 · 빌드에서는 `scripts/package-info.mjs` 의 별칭이 패키지 이름을 `src/` 로 잇는다(글꼴 주소
`@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` 는 `src/assets/fonts/` 를 가리킨다).

## 덩어리

첫 화면(빈 화면)은 React(~220 kB) · 선택 상자(~120 kB) · 데모 코드(~200 kB)를 받는다. 편집기 화면(~310 kB) · 글 상자와
원문 편집기(CodeMirror, ~400 kB) · 도형 캔버스(Konva, ~330 kB) · 폴백 글꼴(~550 kB)과 jassub(워커 ~80 kB + wasm ~2.1 MB)는
처음 자막을 열 때 받는다. 편집기 화면 하나가 ~1 MB 로 Vite 의 500 kB 경고를 넘어, `package.json` 의
`config.demoChunks` 로 선택 상자(`select`) · 원문 편집기(`codemirror`: `@codemirror` · `@lezer` · `@uiw` · `codemirror`
· `style-mod` · `w3c-keyname` · `crelt`) · 도형 캔버스(`konva`: `konva` · `react-konva` · `react-reconciler` ·
`its-fine`)를 뗀다. 덩어리를 하나라도 떼면 React 도 따로 떨어진다(`scripts/package-info.mjs`). jassub 는 워커 두 벌
(`jassub-worker` · `jassub-worker-modern`)을 내고 브라우저가 고른 하나만 받는다.

## 부수 효과

루트 `package.json` 의 `"sideEffects": ["**/*.css"]` 는 라이브러리 소비자를 위한 값이다. 데모 파일까지
부수 효과가 없다고 읽히면 데모 빌드가 비어 버리므로 `demo/package.json` 이 `"sideEffects": true` 로 덮는다.

## 헤더

`public/_headers` 가 Cloudflare Pages 의 응답 헤더(CSP 등)다. jassub 때문에 `script-src` 에 `'wasm-unsafe-eval'`,
`worker-src` 에 `blob:` 이 있고, 놓은 동영상은 `media-src blob:` 으로 재생한다(`docs/guides/api.md` "소비자의 CSP").
`./dev` 는 이 파일을 쓰지 않으므로 E2E 는 `npm run preview`(`wrangler pages dev dist`)로 띄운 결과를 본다.

## E2E

`e2e-tests/subtitle.spec.ts` 가 스물한 시나리오를 돈다: 빈 화면과 견본 카드 · 동영상 + SRT 를 열어 자막 캔버스에
그리기 · 큐 글자와 시작 시각 고치기(순서가 바뀐다) · 큐 더하기 · 지우기(오른쪽 버튼 메뉴)와 되돌리기 · 다시 하기 · 전체
1초 늦추기 · 찾아 바꾸기 · 스타일 탭에서 글자 크기 · 사각형 그리기와 다른 시각의 키프레임 · 원문 고쳐 적용 · 내보내기와
다시 열기 · "파일" 메뉴로 견본 열기 · 태그 칩이 있는 줄 고치기 · 목록 위 찾기 막대 · 타임라인의 ◆ 끌기와 되돌리기 · 재생
막대의 재생 · 멈춤 · 프레임 이동 · 기준점 손잡이로 `\pos` · 명령 찾기 · Ctrl/⌘+S 내보내기 · 속성 패널 접기 · 메뉴에서 연
대화상자를 닫은 뒤의 클릭 · 말풍선이 보이는 채로 연 대화상자의 Escape(뒤의 둘은 `docs/guides/publishing.md` 의 "의존성").
`smoke.spec.ts` 는 빈 화면과 보안 헤더를 본다. 모든 시험이 끝에 콘솔 오류 · 경고 · 미처리 예외 · CSP 위반 0 을
본다(`e2e-tests/fixtures.ts`).

준비물은 `e2e-tests/files/` 에 커밋했다: `clip.webm`(`make.mjs` 가 ffmpeg 로 만든 VP9 320 × 240 · 5초) · `talk.srt`(큐
셋) · `talk.ass`(스타일 둘 · 큐 둘) · `talk.shapes.json`(사각형 트랙 하나). CI 에는 ffmpeg 가 필요 없다.
