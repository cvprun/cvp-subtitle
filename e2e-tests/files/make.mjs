/**
 * E2E · 브라우저 스모크 준비물을 만든다(`./node e2e-tests/files/make.mjs`). 결과 파일을 커밋한다. ffmpeg 가
 * 필요하다(만든 파일만 쓰는 시험에는 필요 없다).
 *
 * - clip.webm: 320 × 240, 25 fps, 5초 시험 패턴(ffmpeg `testsrc`). 코덱은 VP9 다. Playwright 의 Chromium 은 H.264 를
 *   풀지 못한다
 *
 * 같은 폴더의 자막(`talk.srt` 큐 셋 · `talk.ass` 스타일 둘과 큐 둘)과 도형 파일(`talk.shapes.json` 사각형 트랙
 * 하나)은 손으로 쓴 파일이다.
 */
import {execFileSync} from 'node:child_process';

const DIR = import.meta.dirname;

function ffmpeg(...args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    cwd: DIR,
    stdio: 'inherit',
  });
}

ffmpeg(
  '-f',
  'lavfi',
  '-i',
  'testsrc=size=320x240:rate=25',
  '-t',
  '5',
  '-c:v',
  'libvpx-vp9',
  '-b:v',
  '150k',
  '-pix_fmt',
  'yuv420p',
  // 만든 시각 등 바뀌는 메타데이터를 빼 다시 만들어도 같은 파일이 나오게 한다.
  '-map_metadata',
  '-1',
  '-fflags',
  '+bitexact',
  '-flags:v',
  '+bitexact',
  'clip.webm'
);
