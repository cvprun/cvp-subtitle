import {existsSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import type {Page} from '@playwright/test';

import {expect, test} from './fixtures';

/**
 * 데모 앱의 자막 편집 시나리오(docs/guides/demo-app.md "E2E"). 모든 시험이 끝에 콘솔 오류 · 경고 · CSP 위반 0 을
 * 본다(`fixtures.ts`). 준비물은 `e2e-tests/files/` 에 있다.
 */

const FILES = join(import.meta.dirname, 'files');

/** 위 띠의 "파일 열기" 로 고른 것처럼 넣는다. */
async function openFiles(page: Page, ...paths: string[]) {
  await page
    .getByTestId('file-input')
    .setInputFiles(
      paths.map(path => (path.startsWith('/') ? path : join(FILES, path)))
    );
}

/** 큐 목록의 줄. */
const rows = (page: Page) => page.getByTestId('event-row');

/** 한 줄의 시작 · 끝 칸. */
async function cueTimes(page: Page, index: number): Promise<string[]> {
  const cells = rows(page).nth(index).locator('td');
  return [await cells.nth(2).innerText(), await cells.nth(3).innerText()];
}

/** 큐 목록의 글자 칸. */
const cueTexts = (page: Page) => page.getByTestId('cue-text').allInnerTexts();

/** 자막 캔버스의 투명하지 않은 점 수. 제어권이 워커에 있어 2D 캔버스에 옮겨 그려 센다. */
function paintedPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="subtitle-overlay"]'
    );
    if (!canvas || !canvas.width || !canvas.height) return 0;
    const scratch = document.createElement('canvas');
    scratch.width = canvas.width;
    scratch.height = canvas.height;
    const ctx = scratch.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(canvas, 0, 0);
    const {data} = ctx.getImageData(0, 0, scratch.width, scratch.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
    return count;
  });
}

/** 동영상을 그 시각으로 옮긴다(편집기는 `seeked` 로 재생 위치를 읽는다). */
async function seekVideo(page: Page, seconds: number) {
  await page.evaluate(async time => {
    const video = document.querySelector<HTMLVideoElement>(
      '[data-testid="preview-video"]'
    );
    if (!video) throw new Error('no video');
    if (video.readyState < 1) {
      await new Promise(resolve =>
        video.addEventListener('loadedmetadata', resolve, {once: true})
      );
    }
    await new Promise(resolve => {
      video.addEventListener('seeked', resolve, {once: true});
      video.currentTime = time;
    });
  }, seconds);
}

test.beforeEach(async ({page}) => {
  await page.goto('/');
});

test('1. shows the drop hint and the sample cards', async ({page}) => {
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  await expect(page.getByTestId('sample-testPattern')).toBeVisible();
  await expect(page.getByTestId('sample-fromSrt')).toBeVisible();
});

test('2. opens a video with an SRT subtitle and draws it', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.srt');
  await expect(rows(page)).toHaveCount(3);
  await expect(
    page.getByText('talk 자막을 SRT 에서 ASS 로 바꿔 열었습니다.')
  ).toBeVisible();

  // jassub 의 워커 · wasm 이 오류 없이 돌고, 재생하면 자막 캔버스에 그린다.
  await page.evaluate(async () => {
    const video = document.querySelector<HTMLVideoElement>(
      '[data-testid="preview-video"]'
    );
    if (!video) throw new Error('no video');
    video.muted = true;
    video.loop = true;
    video.currentTime = 0.8;
    await video.play();
  });
  await expect.poll(() => paintedPixels(page), {timeout: 20_000}).toBeGreaterThan(0);
});

test('3. edits the text and the start of a cue', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await rows(page).first().click();
  const text = page.getByTestId('cue-text-editor');
  await text.press('End');
  await text.pressSequentially('!');
  await expect(page.getByTestId('cue-text').first()).toHaveText('첫째 줄입니다!');

  // 시작을 둘째 줄 뒤로 옮기면 목록의 순서가 바뀐다.
  const start = page.getByTestId('cue-start');
  await start.fill('0:00:02.50');
  await start.press('Enter');
  await expect
    .poll(() => cueTexts(page))
    .toEqual(['둘째 줄입니다', '첫째 줄입니다!', '셋째 줄입니다']);
});

test('4. adds and deletes cues, then undoes and redoes', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.getByTestId('cue-add').click();
  await expect(rows(page)).toHaveCount(4);

  await rows(page).nth(1).click();
  await rows(page).nth(1).click({button: 'right'});
  await page.getByTestId('event-delete').click();
  await expect(rows(page)).toHaveCount(3);

  await page.getByTestId('subtitle-undo').click();
  await expect(rows(page)).toHaveCount(4);
  await page.getByTestId('subtitle-undo').click();
  await expect(rows(page)).toHaveCount(3);
  await page.getByTestId('subtitle-redo').click();
  await expect(rows(page)).toHaveCount(4);
});

test('5. shifts every cue one second later', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.locator('body').press('Control+i');
  await expect(page.getByTestId('shift-times-dialog')).toBeVisible();
  await page.getByTestId('shift-apply').click();

  await expect.poll(() => cueTimes(page, 0)).toEqual(['0:00:01.50', '0:00:02.80']);
  expect(await cueTimes(page, 1)).toEqual(['0:00:03.00', '0:00:04.00']);
  expect(await cueTimes(page, 2)).toEqual(['0:00:04.50', '0:00:05.80']);
});

test('6. finds a word and replaces it everywhere', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.locator('body').press('Control+h');
  await page.getByTestId('search-query').fill('줄입니다');
  await expect(page.getByTestId('search-status')).toContainText('3');
  await page.getByTestId('search-replacement').fill('행입니다');
  await page.getByTestId('search-replace-all').click();

  await expect
    .poll(() => cueTexts(page))
    .toEqual(['첫째 행입니다', '둘째 행입니다', '셋째 행입니다']);
});

test('7. changes the font size of a style', async ({page}) => {
  await openFiles(page, 'talk.ass');
  await page.getByTestId('open-styles').click();
  const dialog = page.getByTestId('styles-dialog');
  await expect(dialog.getByTestId('style-item')).toHaveCount(2);
  await expect(dialog.getByTestId('style-item').nth(1)).toContainText('Sign');

  await dialog.getByTestId('style-item').nth(1).click();
  await dialog.getByTestId('style-size').fill('28');
  await page.keyboard.press('Escape');

  // 다시 열어도 바뀐 크기다. 원문에도 그 값이 있다.
  await page.getByTestId('open-styles').click();
  await page.getByTestId('styles-dialog').getByTestId('style-item').nth(1).click();
  await expect(page.getByTestId('style-size')).toHaveValue('28');
  await page.keyboard.press('Escape');
  await page.getByTestId('open-raw').click();
  await expect(page.getByTestId('raw-dialog').locator('.cm-content')).toContainText(
    'Style: Sign,Arial,28,'
  );
});

test('8. draws a rectangle and adds a keyframe at another time', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.srt');
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByTestId('shape-empty')).toBeVisible();

  await page.getByTestId('shape-tool-rectangle').click();
  const box = await page.getByTestId('video-stage-box').boundingBox();
  if (!box) throw new Error('no stage');
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.35, {steps: 5});
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, {steps: 5});
  await page.mouse.up();

  await expect(page.getByTestId('shape-track')).toHaveCount(1);
  await expect(page.getByTestId('shape-keyframe')).toHaveCount(1);

  // 다른 시각에서 키프레임을 더한다.
  await seekVideo(page, 2);
  await page.getByTestId('shape-put-keyframe').click();
  await expect(page.getByTestId('shape-keyframe')).toHaveCount(2);
});

test('9. applies an edit made in the source editor', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.getByTestId('open-raw').click();
  const content = page.getByTestId('raw-dialog').locator('.cm-content');
  await content.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(
    '\nDialogue: 0,0:00:04.90,0:00:05.00,Default,,0,0,0,,원문에서 더한 줄'
  );
  await page.getByTestId('raw-apply').click();
  await page.keyboard.press('Escape');

  await expect(rows(page)).toHaveCount(4);
  expect(await cueTexts(page)).toContain('원문에서 더한 줄');
});

test('10. exports the subtitle and its shapes and opens them again', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.ass', 'talk.shapes.json');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId('shape-track')).toHaveCount(1);
  await page.getByTestId('cue-add').click();
  await expect(rows(page)).toHaveCount(3);

  const dir = mkdtempSync(join(tmpdir(), 'cvp-subtitle-e2e-'));
  const downloads: string[] = [];
  page.on('download', download => {
    const path = join(dir, download.suggestedFilename());
    downloads.push(download.suggestedFilename());
    void download.saveAs(path);
  });
  await page.getByTestId('export').click();
  await expect.poll(() => downloads.sort()).toEqual(['talk.ass', 'talk.shapes.json']);
  await expect(page.getByTestId('unexported')).toHaveCount(0);

  // 새로 고친 뒤 내보낸 두 파일과 동영상을 다시 놓는다.
  await page.reload();
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await expect
    .poll(() => downloads.every(name => existsSync(join(dir, name))))
    .toBe(true);
  await openFiles(
    page,
    'clip.webm',
    join(dir, 'talk.ass'),
    join(dir, 'talk.shapes.json')
  );
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByTestId('shape-track')).toHaveCount(1);
  await expect(page.getByTestId('shape-track')).toContainText('box');
});

test('11. opens a sample set', async ({page}) => {
  await page.getByTestId('sample-testPattern').click();
  // 견본 ASS 의 구운 도형 줄은 목록에 보이지 않는다(주석 줄 포함 사람이 쓴 일곱 줄).
  await expect(rows(page)).toHaveCount(7);
  await expect(page.getByTestId('shape-track')).toHaveCount(1);
  await expect(page.getByTestId('session-names')).toContainText('test-pattern.webm');
  await expect(page.getByTestId('preview-video')).toHaveAttribute('src', /^blob:/);

  // 위 막대의 견본 메뉴로 다른 묶음을 고르면 바꾸기 전에 묻지 않는다(바뀐 것이 없다).
  await page.getByTestId('sample-menu').click();
  await page.getByRole('option', {name: 'Test pattern · SRT'}).click();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.getByTestId('confirm-dialog')).toHaveCount(0);
});
