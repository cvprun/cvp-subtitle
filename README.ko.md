# cvp-subtitle

[English](README.md)

React 용 ASS 자막 편집기([`@cvprun/subtitle`](https://www.npmjs.com/package/@cvprun/subtitle))와 그 위에 만든 서버
없는 데모 앱이다. 데모에 동영상과 ASS · SRT · WebVTT 파일을 놓으면 영상 위에서 자막을 고치고 ASS 로 내보낸다. 파일은
브라우저 밖으로 나가지 않는다.

> 작업 중: CVP 동영상 라이브러리의 편집기를 이곳으로 옮기고 있다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48943
```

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

[MIT](LICENSE).
