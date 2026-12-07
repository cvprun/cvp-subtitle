# 이식 기준

이 저장소의 편집기 코드는 CVP 동영상 라이브러리(videos.cvp.run, 비공개 저장소)의 자막 편집기에서 옮겼다. 옮긴 뒤로
두 곳의 코드는 따로 자란다. 원본 쪽에서 고친 것을 따라오려면 아래 기준 커밋부터의 차이를 본다.

| 무엇                 | 저장소                                | 기준 커밋 |
| -------------------- | ------------------------------------- | --------- |
| 편집기 코드          | videos.cvp.run                        | `5c2a6b2` |
| 도구 · 빌드 · CI     | [cvp-labeling-timeseries][timeseries] | `b22c100` |
| 브라우저 스모크 방식 | [cvp-labeling-3d][3d]                 | `146f482` |

[timeseries]: https://github.com/cvprun/cvp-labeling-timeseries
[3d]: https://github.com/cvprun/cvp-labeling-3d

## 경로 대응

원본의 경로는 `src/react-app/` 아래다.

| 원본                | 이 저장소      | 비고                                       |
| ------------------- | -------------- | ------------------------------------------ |
| `lib/subtitle/*.ts` | `src/lib/*.ts` | 파일 이름 그대로. `core` 진입점이 내보낸다 |

## 옮기며 바꾼 것

### 핵심 모듈(`src/lib/`)

- 가져오기 경로: `@/lib/subtitle/x` · `./x` → `@/lib/x`(라이브러리 안에서는 상대 경로를 쓰지 않는다)
- `document.ts`: `createEmptyAssText(options?)` 를 더했다. 원본 앱이 새 자막 트랙을 만들 때 쓰는 내용
  (`serializeAssDocument(emptyAssDocument(name))`)과 같고 좌표계(`playResX` · `playResY`)만 바꿀 수 있다
- `stage.ts`: `videoAspect` 의 인자 타입을 `HTMLVideoElement` 에서 모양 타입 `VideoSize`(`videoWidth` ·
  `videoHeight`)로 바꿨다. `core` 진입점의 타입 선언이 DOM 타입에 기대지 않게 하려는 것이고 동작은 같다
