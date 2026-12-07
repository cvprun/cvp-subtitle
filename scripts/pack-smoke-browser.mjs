/**
 * 자막 패키지의 브라우저 스모크(`scripts/pack-check.mjs` 가 tarball 스모크 뒤에 부른다, docs/guides/publishing.md).
 * cvp-labeling-3d 의 같은 이름 스크립트를 본떴다.
 *
 * 소비자처럼 tarball 을 설치한 폴더에서 `SubtitleOverlay` 를 쓰는 페이지(시험 영상 + 짧은 ASS + 패키지의 폴백
 * 글꼴)를 `vite build` 하고, 데모 앱과 같은 CSP(`public/_headers`)로 띄워 헤드리스 Chromium 에서 아래를 본다.
 *
 * - jassub 의 워커가 뜨고(워커 · wasm 을 소비자의 번들러가 낸다) 재생하면 자막 캔버스에 투명하지 않은 점이 생긴다
 * - 폴백 글꼴(`@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2`)을 받는다
 * - 응답 오류(4xx · 5xx) · 콘솔 오류 · 페이지 오류 · CSP 위반 · 워커의 `error` · `onError` 가 0 이다
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {chromium} from '@playwright/test';
import react from '@vitejs/plugin-react';
import {build, preview} from 'vite';

const PORT = 48963;

/** 의존성 모듈의 덩어리 이름(`vendor-<패키지>`). */
function vendorChunk(id) {
  const m = /node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id);
  return m ? `vendor-${m[1].replace(/[@\\/]/g, '-')}` : null;
}

/** `public/_headers` 의 `/*` 절에서 CSP 를 읽는다. */
function demoCsp(root) {
  const line = readFileSync(join(root, 'public/_headers'), 'utf8')
    .split('\n')
    .find(l => l.trim().startsWith('Content-Security-Policy:'));
  if (!line) throw new Error('public/_headers 에 CSP 가 없다');
  return line.trim().slice('Content-Security-Policy:'.length).trim();
}

const ASS = `[Script Info]
ScriptType: v4.00+
PlayResX: 640
PlayResY: 360

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Not A Real Font,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,3,0,5,20,20,20,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,9:00:00.00,Default,,0,0,0,,한글 자막 Smoke
`;

const PAGE = `
import {createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {SubtitleOverlay} from '@cvprun/subtitle';
import '@cvprun/subtitle/style.css';
import fontUrl from '@cvprun/subtitle/fonts/cvp-subtitle-kr.woff2';

const ASS = ${JSON.stringify(ASS)};

// 오버레이가 만드는 워커를 세어 두고 오류를 모은다.
const workerErrors = [];
let workers = 0;
const NativeWorker = window.Worker;
window.Worker = class extends NativeWorker {
  constructor(url, options) {
    super(url, options);
    workers += 1;
    this.addEventListener('error', () => workerErrors.push(String(options?.name ?? url)));
  }
};

const overlayErrors = [];
const box = document.createElement('div');
box.style.cssText = 'position:relative;width:640px;height:360px;background:#000';
const video = document.createElement('video');
video.muted = true;
video.playsInline = true;
video.style.cssText = 'width:100%;height:100%';
video.loop = true;
video.src = '/clip.webm';
// jassub 는 영상 프레임(requestVideoFrameCallback)에 맞춰 그린다. 멈춘 처음 화면에는 아직 그리지 않으므로 재생한다.
void video.play();
const layer = document.createElement('div');
layer.style.cssText = 'position:absolute;inset:0';
box.append(video, layer);
document.body.append(box);

createRoot(layer).render(
  createElement(SubtitleOverlay, {
    video,
    assText: ASS,
    fallbackFontUrl: fontUrl,
    onError: error => overlayErrors.push(String(error && error.stack || error)),
  })
);

/** 자막 캔버스를 2D 캔버스에 옮겨 그려 투명하지 않은 점을 센다(제어권이 워커에 있어 직접 읽지 못한다). */
function paintedPixels() {
  const canvas = document.querySelector('[data-testid="subtitle-overlay"]');
  if (!canvas || !canvas.width || !canvas.height) return 0;
  const scratch = document.createElement('canvas');
  scratch.width = canvas.width;
  scratch.height = canvas.height;
  const ctx = scratch.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  const {data} = ctx.getImageData(0, 0, scratch.width, scratch.height);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
}

async function run() {
  const started = performance.now();
  let painted = 0;
  while (performance.now() - started < 25_000) {
    painted = paintedPixels();
    if (painted > 0 || overlayErrors.length > 0) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return {painted, workers, workerErrors, overlayErrors, fontUrl};
}

run().then(
  result => (window.__smoke = result),
  error => (window.__smoke = {error: String(error && error.stack || error)})
);
`;

/** @param {{root: string, smoke: string}} options */
export default async function browserSmoke({root, smoke}) {
  const dir = join(smoke, 'browser');
  mkdirSync(join(dir, 'public'), {recursive: true});
  writeFileSync(join(dir, 'main.js'), PAGE);
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>\n'
  );
  writeFileSync(
    join(dir, 'public/clip.webm'),
    readFileSync(join(root, 'e2e-tests/files/clip.webm'))
  );

  // 소비자처럼 빌드한다: React 플러그인이 의존성(Radix · lucide)의 "use client" 지시문을 처리한다.
  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    plugins: [react()],
    build: {
      rolldownOptions: {
        output: {
          // 의존성은 패키지마다 덩어리를 나눈다(한 덩어리가 Vite 의 500 kB 경고를 넘지 않는다, pack-check.mjs 와 같다).
          codeSplitting: {
            groups: [{name: vendorChunk, debugName: 'vendor', test: /node_modules/}],
          },
        },
      },
    },
  });

  const server = await preview({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    preview: {
      port: PORT,
      strictPort: true,
      headers: {'Content-Security-Policy': demoCsp(root)},
    },
  });
  const browser = await chromium.launch();
  const problems = [];
  const fonts = [];
  try {
    const page = await browser.newPage();
    page.on(
      'console',
      m => m.type() === 'error' && problems.push(`console: ${m.text()}`)
    );
    page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
    page.on('response', r => {
      if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
      if (/cvp-subtitle-kr.*\.woff2$/.test(r.url())) fonts.push(r.status());
    });
    await page.goto(`http://localhost:${PORT}/`);
    const done = await page
      .waitForFunction(() => '__smoke' in globalThis, null, {timeout: 30_000})
      .then(() => true)
      .catch(() => false);
    const result = done ? await page.evaluate(() => globalThis.__smoke) : null;
    console.log('브라우저 스모크:', JSON.stringify(result));
    if (!result) problems.push('30초 안에 끝나지 않았다');
    else if (result.error) problems.push(result.error);
    else {
      if (!(result.painted > 0)) problems.push('자막 캔버스에 그려진 점이 없다');
      if (result.workers < 1) problems.push('jassub 워커가 뜨지 않았다');
      if (result.workerErrors.length > 0)
        problems.push(`워커 오류: ${result.workerErrors.join(', ')}`);
      if (result.overlayErrors.length > 0)
        problems.push(`오버레이 오류: ${result.overlayErrors.join(', ')}`);
      if (!fonts.includes(200)) problems.push('폴백 글꼴을 받지 않았다');
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.httpServer.close(resolve));
  }
  if (problems.length > 0) {
    throw new Error(`브라우저 스모크 실패:\n${problems.join('\n')}`);
  }
}
