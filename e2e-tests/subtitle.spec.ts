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

/** 한 줄의 시작 · 끝. */
async function cueTimes(page: Page, index: number): Promise<string[]> {
  const row = rows(page).nth(index);
  return [
    await row.getByTestId('cue-row-start').innerText(),
    await row.getByTestId('cue-row-end').innerText(),
  ];
}

/** 큐 목록의 글. 펼친 줄은 글 상자의 글이다. */
function cueTexts(page: Page): Promise<string[]> {
  return rows(page).evaluateAll(list =>
    list.map(row => {
      const text = row.querySelector<HTMLElement>(
        '[data-testid="cue-text"], [data-testid="cue-text-editor"]'
      );
      return text?.innerText.trim() ?? '';
    })
  );
}

/** 줄의 머리(번호 · 시간)를 누른다 — 펼친 줄의 가운데는 글 상자다. */
function clickRow(page: Page, index: number, button: 'left' | 'right' = 'left') {
  return rows(page)
    .nth(index)
    .click({button, position: {x: 12, y: 10}});
}

/** "도구" 메뉴의 항목을 고른다. */
async function runTool(page: Page, id: string) {
  await page.getByTestId('subtitle-tools').click();
  await page.getByTestId(`tools-${id}`).click();
}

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
  await clickRow(page, 0);
  const text = page.getByTestId('cue-text-editor');
  await text.click();
  await text.press('End');
  await text.pressSequentially('!');
  await expect.poll(async () => (await cueTexts(page))[0]).toBe('첫째 줄입니다!');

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

  await clickRow(page, 1);
  await clickRow(page, 1, 'right');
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
  await page.getByTestId('inspector-tab-styles').click();
  const panel = page.getByTestId('styles-panel');
  await expect(panel.getByTestId('style-item')).toHaveCount(2);
  await expect(panel.getByTestId('style-item').nth(1)).toContainText('Sign');

  await panel.getByTestId('style-item').nth(1).click();
  await panel.getByTestId('style-size').fill('28');
  await panel.getByTestId('style-size').press('Enter');

  // 속성 탭에 갔다 와도 바뀐 크기다. 원문에도 그 값이 있다.
  await page.getByTestId('inspector-tab-properties').click();
  await page.getByTestId('inspector-tab-styles').click();
  await page.getByTestId('styles-panel').getByTestId('style-item').nth(1).click();
  await expect(page.getByTestId('style-size')).toHaveValue('28');
  await runTool(page, 'raw');
  await expect(page.getByTestId('raw-dialog').locator('.cm-content')).toContainText(
    'Style: Sign,Arial,28,'
  );
});

test('8. draws a rectangle and adds a keyframe at another time', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.srt');
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByTestId('shape-empty')).toBeVisible();

  await page.getByTestId('shape-draw-menu').click();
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

  await runTool(page, 'raw');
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

  // "파일" 메뉴의 견본으로 다른 묶음을 고르면 바꾸기 전에 묻지 않는다(바뀐 것이 없다).
  await page.getByTestId('file-menu').click();
  await page.getByTestId('sample-menu').click();
  await page.getByTestId('sample-fromSrt').click();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.getByTestId('confirm-dialog')).toHaveCount(0);
});

test('12. edits a tagged line without losing its tags', async ({page}) => {
  await page.getByTestId('sample-testPattern').click();
  await expect(rows(page)).toHaveCount(7);
  const index = (await cueTexts(page)).findIndex(text => text.startsWith('굵게'));
  await clickRow(page, index);

  // 태그는 칩으로 보이고, 글을 고쳐도 남는다.
  const text = page.getByTestId('cue-text-editor');
  await expect(text.getByTestId('cue-text-chip')).toHaveCount(6);
  await text.click();
  // 글이 접혀 보이면 End 는 보이는 줄의 끝이다. 글의 끝으로 간다.
  await text.press('Control+End');
  await text.pressSequentially(' 끝');
  await page.getByTestId('cue-show-tags').click();
  await expect(page.getByTestId('cue-text-editor')).toHaveText(
    '{\\b1}굵게{\\b0}, {\\i1}기울여{\\i0}, {\\c&H00FFFF&}색을 바꿔{\\r} 적을 수 있습니다. 끝'
  );
});

test('13. finds a word in the bar above the list', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.locator('body').press('Control+f');
  await expect(page.getByTestId('find-bar')).toBeVisible();
  await page.getByTestId('search-query').fill('둘째');
  await expect(page.getByTestId('search-status')).toContainText('1');
  await expect(rows(page).nth(1)).toHaveAttribute('data-match', 'true');
  await expect(rows(page).nth(0)).not.toHaveAttribute('data-match', 'true');

  await page.getByTestId('search-query').press('Escape');
  await expect(page.getByTestId('find-bar')).toHaveCount(0);
});

test('14. drags a shape keyframe along the timeline', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.ass', 'talk.shapes.json');
  const keyframe = page.getByTestId('shape-keyframe');
  await expect(keyframe).toHaveAttribute('data-time', '0');

  const box = await keyframe.boundingBox();
  if (!box) throw new Error('no keyframe');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + box.height / 2, {steps: 8});
  await page.mouse.up();
  await expect
    .poll(async () => Number(await keyframe.getAttribute('data-time')))
    .toBeGreaterThan(0.5);

  // 되돌리면 제자리다.
  await page.getByTestId('subtitle-undo').click();
  await expect(keyframe).toHaveAttribute('data-time', '0');
});

test('15. plays, pauses and steps a frame from the player bar', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.srt');
  await expect(rows(page)).toHaveCount(3);
  await page.evaluate(() => {
    const video = document.querySelector<HTMLVideoElement>(
      '[data-testid="preview-video"]'
    );
    if (video) video.muted = true;
  });

  const play = page.getByTestId('player-play');
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'playing');
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'paused');

  await seekVideo(page, 1);
  const time = page.getByTestId('player-time');
  const before = await time.innerText();
  await page.getByTestId('player-frame-forward').click();
  await expect(time).not.toHaveText(before);
  await page.getByTestId('player-frame-back').click();
  await expect(time).toHaveText(before);
});

test('16. drags a cue by its anchor into \\pos', async ({page}) => {
  await openFiles(page, 'clip.webm', 'talk.srt');
  await expect(rows(page)).toHaveCount(3);
  await page.getByTestId('player-next-cue').click();

  const handle = page.locator('[data-testid="cue-anchor"][data-selected="true"]');
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox();
  if (!box) throw new Error('no anchor');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y - 60, {steps: 6});
  await page.mouse.up();

  // 놓은 자리가 속성 패널의 X · Y 이고, 줄의 글에 \pos 가 들어간다.
  const x = page.getByTestId('cue-position-x');
  await expect(x).not.toHaveValue('');
  await expect(x).toHaveValue((await handle.getAttribute('data-x')) ?? '');
  await expect(page.getByTestId('cue-position-y')).toHaveValue(
    (await handle.getAttribute('data-y')) ?? ''
  );
  await page.getByTestId('cue-show-tags').click();
  await expect(page.getByTestId('cue-text-editor')).toHaveText(
    /^\{\\pos\(\d+,\d+\)\}첫째 줄입니다$/
  );
});

test('17. runs a command from the palette', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  await page.locator('body').press('Control+k');
  await page.getByTestId('command-palette-input').fill('스타일 탭');
  await page.getByTestId('command-palette-input').press('Enter');
  await expect(page.getByTestId('command-palette')).toHaveCount(0);
  await expect(page.getByTestId('inspector-tab-styles')).toHaveAttribute(
    'data-state',
    'active'
  );
});

test('18. exports with Ctrl+S', async ({page}) => {
  await openFiles(page, 'talk.srt');
  await page.getByTestId('cue-add').click();
  await expect(page.getByTestId('unexported')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.locator('body').press('Control+s');
  expect((await download).suggestedFilename()).toBe('talk.ass');
  await expect(page.getByTestId('unexported')).toHaveCount(0);
});

test('19. folds the inspector away and back', async ({page}) => {
  await openFiles(page, 'talk.srt');
  const inspector = page.getByTestId('subtitle-editor-inspector');
  await expect(inspector).toBeVisible();

  await page.getByTestId('subtitle-inspector-toggle').click();
  await expect(inspector).toBeHidden();
  await page.getByTestId('subtitle-inspector-toggle').click();
  await expect(inspector).toBeVisible();
});

test('20. takes clicks again after a dialog opened from a menu closes', async ({
  page,
}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  // 줄의 오른쪽 버튼 메뉴가 대화상자를 연다. 대화상자를 닫은 뒤 body 에 pointer-events: none 이 남으면 다음 클릭이
  // 닿지 않는다(src/dependencies.test.ts).
  await clickRow(page, 1, 'right');
  await page.getByTestId('event-shift-times').click();
  await expect(page.getByTestId('shift-times-dialog')).toBeVisible();
  await page.getByTestId('shift-apply').click();
  await expect(page.getByTestId('shift-times-dialog')).toBeHidden();
  await page.getByTestId('cue-add').click({timeout: 5_000});
  await expect(rows(page)).toHaveCount(4);
});

test('21. closes a dialog with one Escape while a tooltip is showing', async ({
  page,
}) => {
  await openFiles(page, 'talk.srt');
  await expect(rows(page)).toHaveCount(3);

  // 말풍선은 대화상자보다 먼저 열린 층이다. Escape 는 나중에 열린 대화상자가 받는다(src/dependencies.test.ts).
  await page.getByTestId('subtitle-command-palette').hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('Control+i');
  const dialog = page.getByTestId('shift-times-dialog');
  await expect(dialog).toBeVisible();
  // Radix 는 층이 열린 뒤 effect 에서 Escape 를 받을 층을 바꾼다. 사람처럼 대화상자가 다 열린 뒤에 누른다.
  await dialog.evaluate(element =>
    Promise.all(element.getAnimations().map(animation => animation.finished))
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
