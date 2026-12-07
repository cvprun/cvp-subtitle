# cvp-subtitle

[한국어](README.ko.md)

An ASS subtitle editor for React, published as
[`@cvprun/subtitle`](https://www.npmjs.com/package/@cvprun/subtitle), and a server-less demo app
built on it. Drop a video and an ASS, SRT or WebVTT file into the demo, edit the cues over the
video and export ASS. Files never leave your device.

> Work in progress: the editor is being moved here from the CVP video library.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48943
```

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

[MIT](LICENSE).
