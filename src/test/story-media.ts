/**
 * 스토리가 재생할 짧은 동영상. 스토리북에는 재생할 미디어 파일이 없으므로, 색이 바뀌고 초를 적는 캔버스를
 * `MediaRecorder` 로 몇 초 녹화해 blob 주소로 돌려준다(Chromium · Firefox). 스토리의 `loaders` 에서 부른다.
 */
export async function recordTestPattern(seconds = 4): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  const started = performance.now();
  let raf = 0;
  const draw = () => {
    const elapsed = (performance.now() - started) / 1000;
    if (ctx) {
      ctx.fillStyle = `hsl(${(elapsed * 60) % 360} 40% 30%)`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(255 255 255 / 0.6)';
      ctx.font = '48px monospace';
      ctx.fillText(`${elapsed.toFixed(1)}s`, 24, 72);
    }
    raf = requestAnimationFrame(draw);
  };
  draw();
  const recorder = new MediaRecorder(canvas.captureStream(25), {
    mimeType: 'video/webm',
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = event => chunks.push(event.data);
  const stopped = new Promise<void>(resolve => {
    recorder.onstop = () => resolve();
  });
  recorder.start();
  await new Promise(resolve => setTimeout(resolve, seconds * 1000));
  recorder.stop();
  await stopped;
  cancelAnimationFrame(raf);
  return URL.createObjectURL(new Blob(chunks, {type: 'video/webm'}));
}
