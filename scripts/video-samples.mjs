/**
 * 데모의 견본 영상(`public/samples/test-pattern/`)을 만든다. 결과 파일을 커밋한다. ffmpeg(libvpx · libwebp)가
 * 필요하다(만든 파일만 쓰는 빌드 · 시험에는 필요 없다).
 *
 *   ./node scripts/video-samples.mjs
 *
 * - `test-pattern.webm`: ffmpeg 의 시험 패턴(`testsrc2`)을 640 × 360, 25 fps, 10초로 만든다. 소리는 없다. 코덱은
 *   VP9 다 — Chromium · Firefox · Safari(16 이상)가 풀고, Playwright 의 Chromium 도 푼다(H.264 는 풀지 못한다)
 * - `thumb.webp`: 2초 프레임을 512 폭으로 줄인 카드 그림
 *
 * 만든 시각 등 바뀌는 메타데이터를 빼 다시 만들어도 같은 파일이 나온다. 자막(`.ass` · `.srt`)과 도형 파일
 * (`.shapes.json`)은 손으로 쓴 파일이다. 출처와 라이선스는 `public/samples/LICENSES.md` 에 있다.
 */
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

const OUT = join(import.meta.dirname, '..', 'public', 'samples', 'test-pattern');

function ffmpeg(...args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    cwd: OUT,
    stdio: 'inherit',
  });
}

const BITEXACT = [
  '-map_metadata',
  '-1',
  '-fflags',
  '+bitexact',
  '-flags:v',
  '+bitexact',
];

mkdirSync(OUT, {recursive: true});
ffmpeg(
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=640x360:rate=25',
  '-t',
  '10',
  '-c:v',
  'libvpx-vp9',
  '-b:v',
  '300k',
  '-pix_fmt',
  'yuv420p',
  // 1초마다 키 프레임 — 타임라인에서 찾아가는 것이 빠르다.
  '-g',
  '25',
  ...BITEXACT,
  'test-pattern.webm'
);
ffmpeg(
  '-ss',
  '2',
  '-i',
  'test-pattern.webm',
  '-frames:v',
  '1',
  '-vf',
  'scale=512:-2',
  '-c:v',
  'libwebp',
  '-quality',
  '80',
  ...BITEXACT,
  'thumb.webp'
);
