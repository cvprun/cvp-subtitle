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

| 원본                                                                                     | 이 저장소                       | 비고                                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------- |
| `lib/subtitle/*.ts`                                                                      | `src/lib/*.ts`                  | 파일 이름 그대로. `core` 진입점이 내보낸다                                       |
| `stores/subtitle-editor.ts`                                                              | `src/store/subtitle-editor.ts`  | 그대로                                                                           |
| `pages/(app)/proj/videos/[assetId]/subtitles/_X.tsx`                                     | `src/components/X.tsx`          | 앞의 `_` 를 뗐다. 시험 · 스토리도 함께. 아래 "화면 개편" 의 부품은 대응이 끊겼다 |
| `pages/(app)/proj/videos/[assetId]/subtitles/[subtitleId].tsx`                           | `src/SubtitleEditor.tsx`        | 서버 · 라우터를 걷어 내고 prop 으로 조립했다                                     |
| `components/ui/*` · `components/feedback/Hint.tsx` · `components/inputs/NumberInput.tsx` | `src/ui/*`                      | `lib/utils` 의 `cn` 은 `src/ui/cn.ts`                                            |
| `i18n/locales/{ko,en}/videos.json` 의 `subtitleEditor`                                   | `src/i18n/locales/{ko,en}.json` | 네임스페이스 `cvpSubtitle`                                                       |

## 옮기며 바꾼 것

### 핵심 모듈(`src/lib/`)

- 가져오기 경로: `@/lib/subtitle/x` · `./x` → `@/lib/x`(라이브러리 안에서는 상대 경로를 쓰지 않는다)
- `document.ts`: `createEmptyAssText(options?)` 를 더했다. 원본 앱이 새 자막 트랙을 만들 때 쓰는 내용
  (`serializeAssDocument(emptyAssDocument(name))`)과 같고 좌표계(`playResX` · `playResY`)만 바꿀 수 있다
- `stage.ts`: `videoAspect` 의 인자 타입을 `HTMLVideoElement` 에서 모양 타입 `VideoSize`(`videoWidth` ·
  `videoHeight`)로 바꿨다. `core` 진입점의 타입 선언이 DOM 타입에 기대지 않게 하려는 것이고 동작은 같다

### 오버레이(`src/components/SubtitleOverlay.tsx`)

- 글꼴을 가져오지 않는다(`import fontUrl from '@/assets/fonts/…'` 를 걷어 냈다). 주소는 prop `fallbackFontUrl` 로
  받고, 주면 받아서 `availableFonts` · `defaultFont`(`cvp subtitle kr`)에 넣고, 주지 않으면 두 옵션 없이 만든다
  (jassub 의 기본 글꼴, 한글 없음). 라이브러리 빌드가 가져온 자산을 JS 에 base64 로 넣기 때문이다
- 글꼴 캐시는 주소마다 하나다. 받기가 실패(4xx · 5xx)하면 `onError` 로 알린다
- `fallbackFontUrl` 이 바뀌면 렌더러를 다시 만든다(원본은 `video` 가 바뀔 때만)
- 글자가 비어 있다가 나중에 와도 렌더러를 만든다(원본은 `video` 가 붙을 때 글자가 없으면 그 뒤로 만들지 않았다).
  편집기의 미리보기 글자가 디바운스되어 `<video>` 보다 늦게 오기 때문이다
- 스토리는 캔버스 스트림(`captureStream`)을 영상으로 재생한다. jassub 는 영상 프레임에 맞춰 그리므로 원본 스토리의
  빈 `<video>` 위에는 자막이 그려지지 않았다

### 오류 문구(`src/lib/errors.ts`)

- `errorMessage` 만 옮겼다. 서버 오류(`ApiError`)를 문구로 바꾸는 갈래와 `isAbortError` 는 편집기가 쓰지 않는다

### 편집기 화면(`src/components/` · `src/store/`)

- 가져오기 경로만 바꿨다(`./_X` → `@/components/X`, `@/stores/…` → `@/store/…`, `@/components/ui/…` → `@/ui/…`)
- `RawTextEditor`: 앱의 테마 훅(`useTheme`) 대신 prop `colorScheme`(`light` · `dark`)을 받는다. 주지 않으면
  `<html>` 의 `dark` · `light` 클래스와 OS 설정을 따른다(`src/hooks/useColorScheme.ts`). `useMediaQuery` 는 쓰는 곳이
  없어져 옮기지 않았다
- `ui/button.tsx`: 라우터 링크 단추(`ButtonLink`)를 지웠다

### 화면 개편(`docs/plans/editor-redesign.md`)

화면을 다시 짜며 원본 부품을 대신하는 새 부품을 만들었다. 대신한 원본 부품은 지웠고, 원본의 뒤 변경은 손으로 옮긴다.
`src/lib/` 와 스토어는 대응을 지킨다.

- `_EventGrid` → `src/components/CueList`: 9열 표 대신 카드 행(번호 · 시각 · 태그를 걷어 낸 글 · 읽기 속도)이다. 하나만
  고르면 그 줄이 펼쳐져 서식 막대와 글 상자가 보인다(편집 상자의 글 편집을 옮겼다). `⋯` 메뉴 · Delete 키 · "읽기 빠른
  줄만" 거르기를 더했고, 더블클릭 이동은 없앴다(고르면 옮긴다). 여러 줄을 고르면 아래에 "n개 선택 · 선택 해제" 막대가
  보인다
- `_CueEditBox` → `src/components/CueInspector`: 글 밖의 필드를 오른쪽 속성 패널의 구역(시간 · 스타일 · 위치 · 페이드 ·
  읽기 속도 · 접힌 "고급")으로 나눴다. 시작 · 끝에 이름표와 "재생 위치로" 단추(`[` · `]`)를 붙였다. "위치"(정렬 3×3 ·
  X · Y) · "페이드"(들어옴 · 나감 ms)는 원본에 없던 것으로, 글의 줄 전체 태그(`\an` · `\pos` · `\fad`)를 읽고 쓴다 — 맨
  앞 블록에 합치고, 비우면 태그를, 빈 블록이 되면 블록을 지운다. 값이 이 줄의 태그인지 스타일 값인지 보이고 "스타일
  값으로" 가 태그를 지운다. `\move` · 일곱 값의 `\fade` 가 있는 줄은 그 칸을 잠근다. 같은 태그가 여러 번이면 libass 처럼
  처음 것을 읽고 고친다
- `_StyleEditor`: 대화상자 대신 속성 패널의 "스타일" 탭에 든다. 목록 · 편집을 좌우 대신 위아래로 두고, 스타일 카드에
  그 스타일의 글꼴 · 색 · 굵기 · 외곽선색으로 그린 견본 글자를 넣었다. 보조색 · 그림자색 · 불투명 상자 · 숫자 필드는
  "고급" 에 접는다. 자막 속성의 "스타일 편집" 단추가 그 줄의 스타일로 탭을 연다(`selectedName` · `onSelect`)
- 여러 줄을 고르면 속성 패널이 `src/components/MultiInspector`(스타일 · 레이어 일괄 · 시간 이동 · 주석 전환 · 삭제)가
  된다. 원본에는 없던 부품이다
- `_ShapeTools` → `src/components/ShapeDrawMenu`: 늘 보이던 도구 막대 대신 미리보기 아래 줄의 "도형 그리기" 메뉴
  하나다. 고르면 단추가 그 도구를 보이고, 그 단추를 다시 누르거나 Esc 로 그리기를 그만둔다. 같은 줄에 "여기에 자막
  추가"(재생 위치에 새 줄)를 두고, 그리는 동안의 안내도 이 줄에 보인다
- `_ShapePanel` → `src/components/ShapeInspector` 와 타임라인의 도형 레인: 트랙 칩 목록은 타임라인에서 자막 레인
  아래의 도형 레인(트랙마다 한 줄, 첫 키프레임부터 끝 키프레임까지의 막대와 키프레임마다 ◆)이 됐다. 막대나 ◆ 를
  누르면 그 도형을 고르고(◆ 는 그 시각으로 간다) 속성 패널이 도형 속성(이름 · 종류 · 색 · 투명도 · 두께, 키프레임
  목록, 접힌 "고급" 의 보간 간격, 삭제)이 된다. 키프레임마다 삭제 단추가 있어 "재생 위치의 키프레임 삭제" 를
  대신한다(마지막 하나는 지울 수 없다)
- 머리 막대: 원문 단추 · 단축키 팝오버 대신 "도구" 메뉴(찾아 바꾸기 · 시간 일괄 이동 · ASS 원문 편집 · 단축키 보기)와
  찾기 칸 · 속성 패널 접기를 뒀다. 단축키 안내는 대화상자이고 `?` 로도 연다. 단축키는 명령 목록(`src/commands.ts`)으로
  묶는다 — 원본의 `keydown` 분기를 대신한다. host 명령(`commands`)과 원본에 없던 `?` 가 더해졌다. 상태 글자는
  `onSave` 가 없으면 보이지 않는다
- `_SearchDialog` → `src/components/FindBar`: 대화상자 대신 목록 위의 막대다(찾는 동안 목록과 미리보기가 보인다). 찾기
  칸 · 일치 위치(n/m) · 이전 · 다음 · 닫기, 펼치는 바꾸기 줄(바꿀 글 · 바꾸기 · 모두 바꾸기), 옵션 줄(대상 · 대소문자 ·
  정규식 · 모두 선택)이다. Enter 는 다음, Shift+Enter 는 이전, Esc 는 닫기, 바꿀 글 칸의 Enter 는 바꾸기다. 목록은 일치한
  줄을 칠하고 접힌 줄의 글 안에서 맞은 곳을 `<mark>` 로 보인다(`matchRanges`, `core`). 닫으면 칠한 것도 사라진다. 일치가
  없으면 이전 · 다음이 꺼진다
- 글 상자: `<textarea>` 대신 `src/components/CueTextEditor`(CodeMirror 한 칸)다. 오버라이드 블록(`{…}`) · `\n` · `\h` 를
  뜻을 붙인 칩(굵게 · 위치 24,300 · 페이드 등, 모르는 태그는 원문)으로 접고 `\N` 은 실제 줄바꿈으로 보인다. 칩은 한
  글자처럼 지나가고 Backspace 로 통째로 지워지며, 올리면 원문이 보인다. 서식 막대 끝의 `{}` 단추가 칩을 풀어 원문을
  보인다(값은 같다). 값 · 반영 시점 · 되돌리기(편집기 스토어의 기록 하나) · Enter / Shift+Enter / Esc 는 원본과 같고, 한글을
  조합하는 동안에는 올리지 않는다. 타임라인 블록도 태그를 걷어 낸 글을 보인다
- 명령 찾기(`src/components/CommandPalette`, Ctrl/⌘+K · 머리 막대 단추 · "도구" 메뉴): 원본에 없던 것이다. 편집기 명령과
  host 명령을 이름으로 거르고 ↑ · ↓ · Enter 로 실행한다. 쓸 수 없는 명령은 흐리다. 모든 명령은 화면의 단추나 메뉴로도
  닿는다
- 기준점 손잡이: 원본에 없던 것이다. 미리보기에 지금 보이는 줄(주석 제외)마다 기준점 손잡이(`src/components/CueAnchors`,
  고른 줄 ◆ · 다른 줄 ◇)를 겹친다. ◇ 를 누르면 그 줄을 고르고, ◆ 를 끌면 `\pos` 를 쓴다(Shift 는 한 축만, Esc 로 물림).
  끄는 동안 미리보기는 프레임당 한 번 그 자리로 다시 그리고, 놓을 때 되돌리기 한 걸음이 쌓인다. 초점이 있으면 화살표
  키로 1(Shift 는 10) 옮긴다. `\move` 가 있는 줄은 옮기지 않고, 도형을 그리거나 고르는 동안에는 손잡이를 숨긴다
- 스토어: 자막과 도형은 한 번에 하나만 고른다. 자막을 고르면(새 줄 · 복제 · 끼워 넣기 포함) 도형 선택이 풀리고,
  도형을 고르거나 새로 그리면 자막 선택이 풀린다. 원본은 둘을 따로 들었다

### 편집기(`src/SubtitleEditor.tsx`)

페이지(`[subtitleId].tsx`)의 배치 · 단축키 · 미리보기 · 되돌리기 · 저장 · 찾기 · 시간 이동을 그대로 두고, 아래를 바꿨다.

- 서버 호출 · 역할 · 주소 · 재생목록 · 빵부스러기 · 돌아가기 단추 · `beforeunload` 를 걷어 냈다. 처음 자막과 도형은
  `initialAss` · `initialShapes` 로 받고(`documentKey` 가 바뀔 때만 다시 읽는다), 저장은 `onSave({ass, shapes})` 로
  돌려주고, 바뀜은 `onDirtyChange` 로 알린다. 역할(`viewer`) 대신 `readOnly` 다. `onSave` 가 없으면 저장 단추와
  Ctrl/Cmd+S 가 없다
- 머리 막대는 앱의 프로젝트 머리말 대신 자기 막대다. host 는 `headerStart` · `headerEnd` 로 채운다
- 미리보기는 앱의 플레이어(hls.js · 복호화 · 자체 컨트롤) 대신 `PreviewPlayer`(`<video>` + 오버레이)다. 플레이어에
  초점이 있을 때 Space · K · ← · → 는 원본 플레이어와 같다. 동영상이 없으면(`video: null`) 무대는 빈 상자다
- 재생 막대(화면 개편): 브라우저 기본 컨트롤 대신 `src/components/PlayerBar` 다. 편집기는 `PreviewPlayer` 를
  `controls="none"` 으로 쓰고 미리보기 아래 줄에 막대(이전 자막 · 재생/멈춤 · 다음 자막 · 한 프레임 뒤 · 앞 · 시각/길이 ·
  재생 속도 · 음소거와 음량 · 전체 화면)를 "도형 그리기" · "여기에 자막 추가" 와 함께 둔다. 원본에 없던 것: 앞 · 뒤 줄로
  가며 그 줄을 고르기, 프레임 이동(`,` · `.`, `requestVideoFrameCallback` 으로 프레임 길이를 어림하고 모르면 1/30초),
  영상을 눌러 재생/멈춤, 무대(영상 + 자막 + 도형)의 전체 화면. 동영상이 없으면 재생 · 음량 · 전체 화면이 꺼지고 프레임
  이동은 재생 위치를 1/30초씩 옮긴다
- 타임라인의 길이는 자산의 `duration_ms` 대신 `<video>` 의 길이다. 길이를 모르면(동영상 없음 · 메타데이터 전) 마지막
  큐 뒤로 30초를 더 그린다(큐를 뒤로 끌 자리)
- 배치(화면 개편, `docs/plans/editor-redesign.md`): 원본의 "위쪽(미리보기 | 타임라인 · 편집 상자) / 아래쪽(큐 목록)"
  대신 "목록 · 미리보기 · 속성의 세 영역 / 아래 전체 폭 타임라인" 이다. 1024px 미만에서는 미리보기 → 목록 → 속성 →
  타임라인 순으로 쌓는다. 도형 도구는 미리보기 왼쪽 세로 줄 대신 미리보기 아래 줄의 메뉴다
- 목록에서 줄 하나를 고르면 재생 위치가 그 줄의 시작으로 간다(원본은 더블클릭만). Ctrl · Shift 로 여러 줄을 고를
  때는 옮기지 않는다
- 쓰지 않게 된 문구(`title` · `loading` · `notFound` · `back` · `hint` · `stampStart` · `stampEnd` · `tabCues`)는
  옮기지 않았다. 재생하지 못하는 동영상의 안내(`videoUnsupported`)를 더했다

### 도형 키프레임

- "현재 시각에 키프레임" 이 키프레임 범위 밖에서도 키프레임을 더한다. 원본은 지금 모양을 `interpolateShape` 로
  구했는데, 이 함수는 범위 밖에서 null 이라 키프레임이 하나뿐인 트랙(그린 직후)은 다른 시각에 키프레임을 더하지
  못했다. 범위 밖이면 가까운 끝 키프레임의 모양을 쓰는 `keyframeShapeAt`(`core`)을 더해 그것으로 구한다. 그리는
  모양(`interpolateShape`)과 굽기는 그대로다 — 트랙은 첫 키프레임부터 끝 키프레임까지만 보인다. E2E 의 도형
  시나리오(다른 시각에서 키프레임 더하기)를 쓰다 드러났다
- 키프레임의 시각을 옮길 수 있다. 원본은 키프레임을 지우고 다른 시각에 다시 찍어야 했다. 타임라인의 도형 레인에서 ◆ 를
  끌면 그 키프레임이(이웃을 넘지 못한다), 막대를 끌면 트랙 전체가(0초 아래로 가지 못한다) 옮겨진다. 붙임은 자막 블록과
  같은 규칙(재생 위치 · 자막의 시작과 끝)에 다른 키프레임을 더했다. 3px 안쪽의 움직임은 누르기이고, 끄는 동안 미리보기의
  도형이 따라 그려지며, 놓을 때 되돌리기 한 걸음이 쌓인다. Esc 로 물리고, ◆ 에 초점을 두면 ← · →(Shift 는 1초)로 옮기고
  Delete 로 지운다(`moveKeyframe` · `shiftTrack`, `core`)

### 시험

- 페이지 시험 57건 가운데 52건을 `src/SubtitleEditor.test.tsx` 로 옮겼다. 뺀 것: 트랙을 찾지 못함 · 읽기 실패(서버) ·
  돌아가는 주소 두 건 · 재생목록 빵부스러기(라우터). 역할(`viewer`)을 보던 건은 `readOnly` 로 바꿨다
- 스토리는 시험으로 실행하지 않는다(뼈대와 같다). 원본은 스토리 13건을 시험으로도 실행했다
