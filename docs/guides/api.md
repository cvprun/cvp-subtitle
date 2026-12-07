# 라이브러리 API

`@cvprun/subtitle` 은 진입점 둘과 CSS · 글꼴 파일을 낸다.

| 진입점                                         | 내용                                                                                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `@cvprun/subtitle`                             | React 부품(`SubtitleEditor` · `SubtitleOverlay` · `PreviewPlayer`) · 편집기 스토어 · 문구 묶음(`subtitleI18n`). `core` 의 것도 모두 다시 낸다 |
| `@cvprun/subtitle/core`                        | 문서 모델 · 변환 · 도형 굽기. React 와 DOM 을 쓰지 않아 서버 · CLI 에서도 쓴다. 가져오는 패키지는 `ass-compiler` 하나다                       |
| `@cvprun/subtitle/style.css`                   | 컴파일한 CSS(Tailwind 를 쓰지 않는 소비자)                                                                                                    |
| `@cvprun/subtitle/theme.css`                   | Tailwind v4 원본 CSS(Tailwind 를 쓰는 소비자)                                                                                                 |
| `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2` | 한글 폴백 글꼴(OFL 1.1, 같은 폴더의 `OFL.txt` · `NOTICE.md`)                                                                                  |

설치:

```sh
npm i @cvprun/subtitle react react-dom i18next react-i18next
```

## 편집기

`SubtitleEditor` 는 미리보기(동영상 + 자막 + 도형) · 타임라인 · 큐 편집 · 큐 목록 · 스타일 · 원문 · 찾기 · 시간 이동을 한
화면에 둔다. 서버를 모른다: 처음 자막과 도형은 prop 으로 받고, 저장은 `onSave` 로 돌려준다. 높이가 있는 상자 안에
그린다(편집기는 상자를 꽉 채운다).

| prop              | 타입                                        | 뜻                                                                                                               |
| ----------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `documentKey`     | `string`                                    | 문서를 가리키는 키. 바뀌면 처음 값을 다시 읽고 되돌리기 기록을 비운다. 같은 키에서는 처음 값을 다시 읽지 않는다  |
| `video`           | `{src, crossOrigin?} \| null`               | 동영상(https · blob 주소). 없으면 무대는 문서 좌표계 비의 빈 상자이고 타임라인은 마지막 큐 뒤로 30초를 더 그린다 |
| `initialAss`      | `string`                                    | 처음 자막(ASS 전문). SRT · WebVTT 는 `convertToAss` 로 바꿔 넘긴다                                               |
| `initialShapes`   | `readonly ShapeTrack[]`                     | 처음 도형 트랙(`fromSidecar` 로 읽은 것)                                                                         |
| `readOnly`        | `boolean`                                   | 저장 단추와 저장 단축키를 숨기고 "읽기 전용" 을 보인다. 화면 안의 편집은 막지 않는다                             |
| `onSave`          | `(payload: {ass, shapes}) => Promise<void>` | 저장 단추 · Ctrl/Cmd+S. 없으면 둘 다 없다. 끝나면 바뀜 표시를 지우고, 던지면 오류를 머리 막대 아래에 보인다      |
| `onDirtyChange`   | `(dirty: boolean) => void`                  | 바뀜 상태가 바뀔 때(처음 값 포함). 떠나기 확인 등에 쓴다                                                         |
| `fallbackFontUrl` | `string`                                    | 한글 폴백 글꼴의 주소. 아래 "글꼴"                                                                               |
| `colorScheme`     | `'light' \| 'dark'`                         | 원문 편집기의 밝기. 없으면 `<html>` 의 `dark` · `light` 클래스와 OS 설정을 따른다                                |
| `headerStart`     | `ReactNode`                                 | 머리 막대의 왼쪽(제목 등)                                                                                        |
| `headerEnd`       | `ReactNode`                                 | 머리 막대의 오른쪽 끝(내보내기 · 돌아가기 등)                                                                    |
| `commands`        | `readonly SubtitleEditorCommand[]`          | host 의 명령. 도구 메뉴 · 명령 찾기에 보이고 `shortcut` 을 키로 묶는다. 아래 "머리 막대와 명령"                  |
| `className`       | `string`                                    | 바깥 상자의 클래스                                                                                               |

`onSave` 의 `ass` 는 도형이 구워진 ASS 전문이라 어느 플레이어에서나 도형까지 보인다. `shapes` 는 편집할 수 있는 도형
트랙이다. 다시 열어 이어서 고치려면 `toSidecar(shapes)` 를 `.shapes.json` 으로 따로 두고, 다음에 `fromSidecar` 로 읽어
`initialShapes` 에 넘긴다. 구운 줄(효과 `cvp-shape:<트랙 id>`)은 편집기의 큐 목록에 보이지 않는다.

### 저장 예제

```tsx
import {useState} from 'react';

import {
  SubtitleEditor,
  convertToAss,
  detectSubtitleFormat,
  fromSidecar,
  toSidecar,
  type SubtitleEditorSavePayload,
} from '@cvprun/subtitle';
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2';
import '@cvprun/subtitle/style.css';

export function SubtitlePage({
  track,
}: {
  track: {
    id: string;
    text: string;
    fileName: string;
    sidecar?: unknown;
    videoUrl: string;
  };
}) {
  const [dirty, setDirty] = useState(false);
  const format = detectSubtitleFormat(track.text, track.fileName) ?? 'ass';

  async function save({ass, shapes}: SubtitleEditorSavePayload) {
    await fetch(`/api/subtitles/${track.id}`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      // 도형이 없으면 toSidecar 는 null 이다.
      body: JSON.stringify({ass, shapes: toSidecar(shapes)}),
    });
  }

  return (
    <div style={{height: '100vh'}}>
      <SubtitleEditor
        documentKey={track.id}
        video={{src: track.videoUrl}}
        initialAss={convertToAss(track.text, format)}
        initialShapes={track.sidecar ? fromSidecar(track.sidecar) : []}
        onSave={save}
        onDirtyChange={setDirty}
        fallbackFontUrl={fontUrl}
        headerStart={<span>{dirty ? 'Unsaved' : 'Saved'}</span>}
      />
    </div>
  );
}
```

`detectSubtitleFormat` 은 내용으로 먼저 가르고, 모르면 파일 이름의 확장자를 본다. `convertToAss` 는 큐가 하나도 없는
SRT · WebVTT 에서 던진다. `fromSidecar` 는 모양이 어긋나면 빈 배열이고, `id` · `keyframes` 가 없는 트랙은 버린다.

### 머리 막대와 명령

머리 막대는 한 줄이다: `headerStart` · 상태 · 되돌리기 · 다시 실행 · 찾기 칸 · 명령 찾기 · "도구" 메뉴 · 속성 패널
접기 · 저장 · `headerEnd`. 상태 글자(바뀜 · 저장됨)와 저장 단추는 `onSave` 가 있을 때만 보이고, `readOnly` 면 "읽기 전용" 을 보인다.
속성 패널 접기는 1024px 이상에서만 보이고 상태를 저장하지 않는다.

"도구" 메뉴에는 찾아 바꾸기(Ctrl/⌘+H) · 시간 일괄 이동(Ctrl/⌘+I) · ASS 원문 편집 · 단축키 보기(`?`) · 명령 찾기
(Ctrl/⌘+K)가 있고, 구분선 아래에 `commands` 가 `group` 별로 묶인다.

명령 찾기(Ctrl/⌘+K)는 편집기의 모든 명령(재생 · 이전 · 다음 자막 · 자막 추가 · 복제 · 삭제 · 주석 전환 · 도형 그리기 ·
키프레임 · 스타일 탭 · 속성 패널 접기 등)과 `commands` 를 이름 몇 글자로 찾아 실행한다. 이름 · 묶음 이름으로 거르고 ↑ · ↓ ·
Enter 로 실행하며, 지금 쓸 수 없는 명령(`disabled`)은 흐리게 보이고 실행하지 않는다. 여기에만 있는 명령은 없다 — 모두
화면의 단추나 메뉴로도 닿는다.

```ts
interface SubtitleEditorCommand {
  id: string; // 목록 안에서 겹치지 않는 이름
  label: string; // 메뉴 · 명령 찾기의 문구
  group?: string; // 도구 메뉴에서 묶을 이름
  shortcut?: string; // 'Mod+S' 꼴. Mod 는 macOS 의 ⌘, 그 밖의 Ctrl
  disabled?: boolean;
  run(): void;
}
```

`shortcut` 의 수식 키는 `Mod` · `Ctrl` · `Meta` · `Alt` · `Shift` 이고, 마지막 토큰이 키(`KeyboardEvent.key`, 대소문자
무시)다. 수식 키가 없는 단축키(`?` 등)는 글을 쓰는 칸에 초점이 있으면 걸리지 않는다. 편집기의 단축키(Ctrl/⌘+S · Z ·
Shift+Z · F · H · I · K, `?` · `[` · `]` · `,` · `.`)와 겹치면 편집기 것이 이긴다. 다만 `onSave` 가 없으면 편집기는 Ctrl/⌘+S 를 쓰지
않으므로 host 가 묶을 수 있다(데모는 내보내기에 쓴다).

```tsx
<SubtitleEditor
  {...props}
  commands={[
    {
      id: 'export-srt',
      label: 'Export SRT',
      group: 'Export',
      shortcut: 'Mod+E',
      run: exportSrt,
    },
  ]}
/>
```

### 편집기는 한 페이지에 하나

편집기의 상태는 모듈 수준의 스토어(`useSubtitleEditor`, zustand + zundo) 하나에 있다. 한 페이지에 `SubtitleEditor` 를
둘 그리면 같은 상태를 나눠 쓴다. host 가 편집 중인 글을 직접 읽어야 하면 `useSubtitleEditor.getState()` 와
`currentAssText` · `currentShapesText` · `isDirty` 를 쓴다(데모의 내보내기가 이렇게 한다).
스토어의 동작 하나가 되돌리기 한 걸음이다. 도형 트랙은 `addShapeTrack` · `updateShapeTrack` · `removeShapeTrack` ·
`putShapeKeyframe` · `removeShapeKeyframe` · `moveShapeKeyframe`(키프레임 하나의 시각, 이웃을 넘지 못한다) ·
`shiftShapeTrack`(트랙 전체, 0초 아래로 가지 못한다)으로 고친다.

## 자막만 그리기

편집 없이 `<video>` 위에 ASS 를 그리려면 `SubtitleOverlay` 를 동영상과 같은 크기의 상자에 겹친다.

```tsx
<div style={{position: 'relative'}}>
  <video ref={setVideo} src={src} controls />
  <SubtitleOverlay
    video={video}
    assText={ass}
    fallbackFontUrl={fontUrl}
    onError={report}
  />
</div>
```

렌더러는 jassub(libass 의 WebAssembly, 워커 안)이다. 영상 프레임(`requestVideoFrameCallback`)에 맞춰 그리므로 멈춘 첫
화면에는 재생하거나 옮기기 전까지 그리지 않는다. `assText` 가 비면 렌더러를 만들지 않고, 나중에 오면 만든다.
`PreviewPlayer` 는 `<video>` 와 이 오버레이를 묶은 것이다(편집기의 미리보기). 재생 조작은 `controls` 로 고른다.

| `controls`    | 모양                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| `'bar'`(기본) | 영상 아래의 자체 막대: 재생/멈춤 · 한 프레임 앞 · 뒤 · 시각/길이 · 재생 속도 · 음소거와 음량 · 전체 화면 |
| `'native'`    | 브라우저 기본 컨트롤(멈춘 화면에서 아래쪽 자막을 가린다)                                                 |
| `'none'`      | 조작 없음. 바깥에서 막대를 그릴 때(편집기는 미리보기 아래 줄에 이전 · 다음 자막을 더한 막대를 둔다)      |

`'native'` 가 아니면 영상을 눌러 재생/멈춤한다. 프레임 길이는 재생하는 동안 `requestVideoFrameCallback` 으로 어림하고,
모르면 1/30초로 본다. 전체 화면은 영상과 자막을 함께 키우고, 브라우저가 지원하지 않으면 단추를 숨긴다.

```tsx
<PreviewPlayer video={{src}} assText={ass} fallbackFontUrl={fontUrl} controls="bar" />
```

## 글꼴

ASS 가 지정한 글꼴은 브라우저에 없으므로, 오버레이는 `fallbackFontUrl` 의 글꼴로 그린다. 패키지의 글꼴은 한글 ·
라틴 문자를 담은 부분집합이다. 소비자의 번들러가 파일로 내도록 주소로 가져온다.

```ts
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2'; // Vite: 기본 가져오기가 주소다
```

라이브러리 빌드는 글꼴을 JS 에 넣지 않는다. `fallbackFontUrl` 을 주지 않으면 jassub 의 기본 글꼴(한글 없음)로
그린다. 다른 글꼴을 쓰려면 그 주소를 넘긴다.

## 문구

부품의 문구는 i18next 네임스페이스 `cvpSubtitle`(`SUBTITLE_I18N_NS`)에 있고 한국어 · 영어를 싣는다. 앱의 i18next 에
묶음을 등록한다.

```ts
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import {subtitleI18n} from '@cvprun/subtitle';

void i18n.use(initReactI18next).init({
  lng: 'ko',
  resources: {
    ko: {[subtitleI18n.ns]: subtitleI18n.resources.ko},
    en: {[subtitleI18n.ns]: subtitleI18n.resources.en},
  },
});
```

편집기의 하위 부품(대화상자 등)은 `labels` prop 으로 문구를 받고 영어 기본값을 가진다. i18next 를 읽는 것은
`SubtitleEditor` 와 `PreviewPlayer` 뿐이다.

## CSS

| 소비자                | 가져오는 것                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Tailwind 를 쓰지 않음 | `import '@cvprun/subtitle/style.css'`                                                                                        |
| Tailwind v4 를 씀     | 자기 CSS 에서 `@import 'tailwindcss'` 다음에 `@import '@cvprun/subtitle/theme.css'`, 그리고 `@source` 로 패키지의 `dist-lib` |

화면 토큰(`--background` · `--primary` 등)은 CVP 앱과 같다. 다크 모드는 `<html>` 의 `.dark` 클래스나 OS 설정을 따른다.

## 소비자의 CSP

jassub 는 워커 안에서 WebAssembly 를 돌리고, 워커 · wasm 파일은 소비자의 번들러가 낸다(`new URL(…, import.meta.url)`).
엄격한 CSP 를 쓰면 아래가 필요하다(데모의 `public/_headers` 와 같다).

| 지시문        | 값                                        | 까닭                                        |
| ------------- | ----------------------------------------- | ------------------------------------------- |
| `script-src`  | `'self' 'wasm-unsafe-eval'`               | libass 의 WebAssembly                       |
| `worker-src`  | `'self' blob:`                            | jassub 의 워커                              |
| `connect-src` | `'self' blob: data:` + 글꼴 · 자막의 출처 | 워커가 wasm · 글꼴을 `fetch` 한다           |
| `media-src`   | `'self' blob:` + 동영상의 출처            | object URL · 원격 동영상                    |
| `style-src`   | `'self' 'unsafe-inline'`                  | Radix · Konva · CodeMirror 의 인라인 스타일 |
| `img-src`     | `'self' blob: data:`                      | 캔버스 · 아이콘                             |

`pack:check` 의 브라우저 스모크가 tarball 을 설치한 소비자 프로젝트를 이 CSP 로 띄워 워커 · wasm · 글꼴이 막히지 않는지
본다(`docs/guides/publishing.md`).

## `core`

`@cvprun/subtitle/core` 의 주요 함수:

| 무리   | 함수                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 문서   | `parseAssDocument` · `serializeAssDocument` · `emptyAssDocument` · `createEmptyAssText` · `createCue` · `sortCues` · `playResolution`                                                                                                                                                                                                                                 |
| 변환   | `detectSubtitleFormat` · `convertToAss` · `parseSrtCues` · `parseVttCues` · `cuesToAss` · `formatAssTime` · `parseAssTimeInput`                                                                                                                                                                                                                                       |
| 도형   | `createShapeTrack` · `putKeyframe` · `removeKeyframe` · `moveKeyframe` · `shiftTrack` · `keyframeRange` · `interpolateShape` · `keyframeShapeAt` · `shapeToDrawing`                                                                                                                                                                                                   |
| 굽기   | `rebakeDocument` · `bakeShapeTracks` · `stripBakedCues` · `isBakedCue` · `toSidecar` · `fromSidecar`                                                                                                                                                                                                                                                                  |
| 목록   | `rowWindow` · `rowTop` · `scrollTopForRow` — 가상 스크롤. 높이가 다른 행 하나(`expanded`, 펼친 줄)를 받는다                                                                                                                                                                                                                                                           |
| 찾기   | `findMatches` · `replaceAll` · `nextMatch` · `matchRanges`(글 하나에서 맞은 자리 모두)                                                                                                                                                                                                                                                                                |
| 태그   | `insertTag` · `wrapTag` · `toggleTag` · `visibleText` · `tokenizeCueText`(글 · 블록 · 줄바꿈 조각) · `parseTagBlock`(블록 안 태그의 뜻) · `toEditorText` · `fromEditorText` · `readLineTags` · `setAlignmentTag` · `setPositionTag` · `setFadeTag`(줄 전체의 `\an` · `\pos` · `\fad`, 여러 번 있으면 libass 처럼 처음 것) · `anchorPosition`(`\pos` 없는 줄의 기준점) |
| 기준점 | `cueAnchor`(줄의 기준점: `\pos`, 없으면 정렬 · 여백 · 해상도) · `cuesAt`(그 시각에 보이는 줄) · `documentToFraction` · `boxDeltaToDocument` · `lockAxis`(무대 좌표)                                                                                                                                                                                                   |
| 그 밖  | 타임라인 · 색 · 읽기 속도(CPS) · 무대 상자                                                                                                                                                                                                                                                                                                                            |

서버에서 받은 SRT 를 ASS 로 바꿔 저장하는 일, 도형 파일을 ASS 에 다시 굽는 일은 `core` 만으로 된다.

```ts
import {
  convertToAss,
  fromSidecar,
  parseAssDocument,
  rebakeDocument,
  serializeAssDocument,
  stripBakedCues,
} from '@cvprun/subtitle/core';

const doc = parseAssDocument(convertToAss(srtText, 'srt'));
const tracks = fromSidecar(JSON.parse(sidecarText));
const ass = serializeAssDocument(
  rebakeDocument({...doc, cues: stripBakedCues(doc.cues)}, tracks)
);
```
