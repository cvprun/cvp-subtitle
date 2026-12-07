# cvp-subtitle

[한국어](README.ko.md)

An ASS subtitle editor for React, published as
[`@cvprun/subtitle`](https://www.npmjs.com/package/@cvprun/subtitle), and a server-less demo app
built on it. Drop a video and an ASS, SRT or WebVTT file into the demo, edit the cues over the
video and export ASS. Files never leave your device.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48943
```

- **Files**: a video the browser can play (MP4, WebM, MOV) and a subtitle (`.ass`, `.ssa`, `.srt`,
  `.vtt`). SRT and WebVTT are converted to ASS. A `<name>.shapes.json` next to the subtitle brings
  back its editable shape tracks. Drop them anywhere in the window or use **Open files**. A video
  alone starts an empty subtitle; a subtitle alone is edited without a video.
- **Samples**: with nothing open, pick a bundled sample (a test pattern video with an ASS subtitle and
  a shape track, or the same video with an SRT) to start right away. The **Samples** menu in the top
  bar (or **File → Samples** while editing) opens them too.
- **Editor**: a cue list, the preview with the rendered subtitle and shapes, and a properties panel
  (cue, shape or styles) above a full-width timeline with a shape lane. Find and replace bar, time
  shifting, raw ASS, undo and redo, and shape tracks (rectangle, circle, line, polyline, polygon,
  point) with keyframes.
- **Memory only**: everything lives in the tab. Reloading or closing it loses the work, and the
  browser asks first while there is unexported work.
- **Export** (button, **File** menu or Ctrl/⌘+S): downloads `<name>.ass` (shapes baked in, so any
  ASS player shows them) and, when there are shapes, `<name>.shapes.json`. Drop both again with the
  video to keep editing.

## Library

```sh
npm i @cvprun/subtitle react react-dom i18next react-i18next
```

```tsx
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import {
  SubtitleEditor,
  subtitleI18n,
  type SubtitleEditorSavePayload,
} from '@cvprun/subtitle';
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2';
import '@cvprun/subtitle/style.css';

// 1. Register the editor strings (namespace `cvpSubtitle`, ko and en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[subtitleI18n.ns]: subtitleI18n.resources.en},
    ko: {[subtitleI18n.ns]: subtitleI18n.resources.ko},
  },
});

// 2. Render the editor in a box with a height. It reads nothing by itself and hands saves back.
export function Editor({
  id,
  ass,
  videoUrl,
}: {
  id: string;
  ass: string;
  videoUrl: string;
}) {
  async function save({ass, shapes}: SubtitleEditorSavePayload) {
    await storeSomewhere(id, ass, shapes);
  }
  return (
    <div style={{height: '100vh'}}>
      <SubtitleEditor
        documentKey={id}
        video={{src: videoUrl}}
        initialAss={ass}
        onSave={save}
        fallbackFontUrl={fontUrl}
        // Optional: host commands show in the Tools menu and bind their shortcut.
        commands={[{id: 'help', label: 'Help', shortcut: 'F1', run: openHelp}]}
      />
    </div>
  );
}
```

- `@cvprun/subtitle/core` has the document model, SRT and WebVTT conversion and shape baking with no
  React or DOM, for servers and CLIs.
- `SubtitleOverlay` draws ASS over any `<video>` without the editor.
- `PreviewPlayer` is a `<video>` with the overlay and its own player bar below the picture (frame
  stepping, speed, volume, full screen), so paused frames keep the bottom subtitles uncovered;
  `controls="native"` or `"none"` swaps the bar.
- Rendering uses [jassub](https://github.com/ThaUnknown/jassub) (libass in WebAssembly, in a worker).
  A strict CSP needs `'wasm-unsafe-eval'` in `script-src` and `blob:` in `worker-src`.
- Host commands (`commands`) join the editor's Tools menu, keyboard shortcuts and command palette
  (Ctrl/⌘+K); the editor's own shortcuts win a clash.
- Only one editor per page: its state is a module-level store.

See [docs/guides/api.md](docs/guides/api.md) for every prop, the font, the strings, CSS and the CSP.

## Scripts

| Script                  | What                                                                 |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo app dev server (port 48943)                                     |
| `npm run build`         | Type check and build the demo app to `dist/`                         |
| `npm run build:lib`     | Build the library to `dist-lib/` (ESM, type declarations, CSS)       |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests (Playwright, Chromium) against `dist/`              |
| `npm run pack:check`    | Build the library and check the npm package                          |
| `npm run storybook:dev` | Storybook for the library components (port 6033)                     |
| `./check-all.sh`        | Everything above, in CI order                                        |

## License

- Code: [MIT](LICENSE).
- Fallback font (`src/assets/fonts/`, shipped as `@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2`):
  [SIL Open Font License 1.1](src/assets/fonts/OFL.txt). See
  [NOTICE.md](src/assets/fonts/NOTICE.md) for its origin.
- Demo samples (`public/samples/`, not in the npm package): see
  [LICENSES.md](public/samples/LICENSES.md).
