# CLAUDE.md

cvp-subtitle: ASS 자막 편집기 npm 라이브러리(`@cvprun/subtitle`, `src/`)와 서버 없는 데모 앱(`demo/`). 공개
저장소다. 구조와 스크립트는 [README](README.ko.md) 를 본다.

## 명령어

`node`, `npm`, `npx` 대신 `./node`, `./npm`, `./npx` 를 쓴다(저장소 안의 Node 24).

"모두 통과" 는 `./check-all.sh` 의 모든 단계(format · lint · build · pack · storybook · test · e2e) 통과를 뜻한다.
시험 출력에 콘솔 블록(`stderr |` · `stdout |`)이 있으면 실패로 본다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`).

## 두 결과물

| 결과물     | 명령                | 폴더        | 쓰는 곳                                                              |
| ---------- | ------------------- | ----------- | -------------------------------------------------------------------- |
| 데모 앱    | `npm run build`     | `dist/`     | Cloudflare Pages(`React (Vite)` 프리셋)                              |
| 라이브러리 | `npm run build:lib` | `dist-lib/` | npm(`v*` 태그 → `.github/workflows/publish.yml`, Trusted Publishing) |

## 경계

- `src/`(라이브러리)는 `@/…`(자기 `src/`)와 npm 패키지만 가져온다. 상대 경로 · `~/…` · 자기 패키지 이름은 안 된다
- `demo/`(데모 앱)는 `~/…`(자기 `demo/`) · 자기 패키지 이름(공개 진입점) · npm 패키지만 가져온다
- `src/core.ts` 에서 닿는 모듈은 React · DOM 을 쓰지 않는다(서버 · CLI 가 `@cvprun/subtitle/core` 만 쓴다)
- ESLint 와 `src/boundary.test.ts` 가 지킨다
- 데모 앱의 데이터는 메모리에만 있다. 서버 호출을 더하지 않는다

## 공통 파일

`check-all.sh` · `vite.config.ts` · `vitest.config.ts` · `playwright.config.ts` · `tsconfig*.json`(`tsconfig.app.json`
제외) · `scripts/{build-lib,pack-check,package-info}.mjs` · `.github/workflows/*` · `.storybook/main.ts` 등은
`cvp-labeling-*` 저장소와 글자까지 같다. 고치지 말고, 이 저장소만의 일은 `vite.lib.config.ts` · `package.json` ·
`eslint.config.js` · `tsconfig.app.json` 에 둔다.

## 시험

- 라이브러리 시험은 `src/**/*.test.{ts,tsx}`, 데모 시험은 `demo/**/*.test.{ts,tsx}` 다(vitest 프로젝트 `lib` · `demo`)
- E2E(`e2e-tests/`)는 `dist/` 를 `wrangler pages dev` 로 띄워 돈다. 모든 시험이 콘솔 오류 · 경고 · CSP 위반 0 을 본다

## 글

- 커밋은 영어 Conventional Commits(제목 50자 이내)
- README.md 는 영어, README.ko.md · CLAUDE.md · docs/ 는 한국어(문어체 `~한다`)
- 공개 저장소다. 비밀 · 개인 이름 · 이메일 · 비공개 저장소의 경로를 넣지 않는다
