# cvp-subtitle

[English](README.md)

React 용 ASS 자막 편집기([`@cvprun/subtitle`](https://www.npmjs.com/package/@cvprun/subtitle))와 그 위에 만든 서버
없는 데모 앱이다. 데모에 동영상과 ASS · SRT · WebVTT 파일을 놓으면 영상 위에서 자막을 고치고 ASS 로 내보낸다. 파일은
브라우저 밖으로 나가지 않는다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48943
```

- **파일**: 브라우저가 재생하는 동영상(MP4 · WebM · MOV)과 자막(`.ass` · `.ssa` · `.srt` · `.vtt`). SRT · WebVTT 는
  ASS 로 바꿔 연다. 자막 옆의 `<이름>.shapes.json` 을 함께 놓으면 편집할 수 있는 도형 트랙이 돌아온다. 창 어디에 놓아도
  되고 "파일 열기" 로 골라도 된다. 동영상만 놓으면 빈 자막으로, 자막만 놓으면 동영상 없이 편집한다.
- **견본**: 아무것도 열지 않았으면 견본(시험 패턴 영상 + ASS 자막 · 도형 트랙, 같은 영상 + SRT)을 골라 바로 시작한다.
  위 띠의 "견본" 메뉴와 편집 화면의 "파일 → 견본" 도 같다.
- **편집기**: 자막 목록 · 자막과 도형을 그린 미리보기 · 속성 패널(자막 · 도형 · 스타일)과 그 아래 도형 레인이 있는 전체
  폭 타임라인. 찾아 바꾸기 막대 · 시간 이동 · ASS 원문 · 되돌리기와 다시 하기 · 도형 트랙(사각형 · 원 · 선 · 폴리라인 ·
  다각형 · 점)과 키프레임.
- **메모리에만**: 모든 것이 탭 안에 있다. 새로 고치거나 닫으면 작업이 사라지고, 내보내지 않은 작업이 있으면 브라우저가
  먼저 묻는다.
- **내보내기**(단추 · "파일" 메뉴 · Ctrl/⌘+S): `<이름>.ass`(도형을 구워 넣어 어느 ASS 플레이어에서나 보인다)와, 도형이
  있으면 `<이름>.shapes.json` 을 내려받는다. 둘을 동영상과 함께 다시 놓으면 이어서 고친다.

## 라이브러리

```sh
npm i @cvprun/subtitle react react-dom i18next react-i18next
```

편집기는 스스로 읽거나 쓰지 않는다. 처음 자막은 `initialAss` 로 받고, 저장은 `onSave({ass, shapes})` 로 돌려준다.
예제와 모든 prop · 글꼴 · 문구 등록 · CSS · CSP 는 [docs/guides/api.md](docs/guides/api.md) 에 있다.

- `@cvprun/subtitle/core` 는 React · DOM 없이 문서 모델 · SRT · WebVTT 변환 · 도형 굽기를 낸다(서버 · CLI 용).
- `SubtitleOverlay` 는 편집기 없이 어느 `<video>` 위에나 ASS 를 그린다.
- `PreviewPlayer` 는 `<video>` 와 오버레이에 영상 아래의 자체 재생 막대(프레임 이동 · 재생 속도 · 음량 · 전체 화면)를
  붙인 것이다. 멈춘 화면에서도 아래쪽 자막을 가리지 않는다. `controls="native"` · `"none"` 으로 바꾼다.
- 렌더러는 [jassub](https://github.com/ThaUnknown/jassub)(libass 의 WebAssembly, 워커 안)다. 엄격한 CSP 에는
  `script-src` 의 `'wasm-unsafe-eval'` 과 `worker-src` 의 `blob:` 이 필요하다.
- host 의 명령(`commands`)은 편집기의 "도구" 메뉴 · 단축키 · 명령 찾기(Ctrl/⌘+K)에 들어간다. 편집기의 단축키와 겹치면
  편집기 것이 이긴다.
- 편집기는 한 페이지에 하나다(상태가 모듈 수준의 스토어에 있다).

## 스크립트

| 스크립트                | 하는 일                                                     |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | 데모 앱 개발 서버(포트 48943)                               |
| `npm run build`         | 타입 검사와 데모 앱 빌드(`dist/`)                           |
| `npm run build:lib`     | 라이브러리 빌드(`dist-lib/`: ESM · 타입 선언 · CSS)         |
| `npm run preview`       | `dist/` 를 `wrangler pages dev` 로 띄운다(배포와 같은 헤더) |
| `npm test`              | 단위 시험(Vitest)                                           |
| `npm run e2e`           | `dist/` 에 대한 E2E(Playwright, Chromium)                   |
| `npm run pack:check`    | 라이브러리를 빌드하고 npm 패키지를 점검한다                 |
| `npm run storybook:dev` | 라이브러리 부품의 Storybook(포트 6033)                      |
| `./check-all.sh`        | 위의 모든 것을 CI 순서로                                    |

## 라이선스

- 코드: [MIT](LICENSE).
- 폴백 글꼴(`src/assets/fonts/`, 패키지의 `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2`):
  [SIL Open Font License 1.1](src/assets/fonts/OFL.txt). 출처는 [NOTICE.md](src/assets/fonts/NOTICE.md) 에 있다.
- 데모 견본(`public/samples/`, npm 패키지에 들지 않는다): [LICENSES.md](public/samples/LICENSES.md) 를 본다.
