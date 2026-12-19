import { test, expect } from '@playwright/test';

const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
let contexts = [];
test.afterEach(async () => {
  for (const context of contexts) await context.close();
  contexts = [];
});

async function openPair(browser, mp4 = false) {
  const aContext = await browser.newContext(mobile);
  const bContext = await browser.newContext(mobile);
  contexts.push(aContext, bContext);
  if (mp4)
    await bContext.addInitScript(() => {
      const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
      MediaRecorder.isTypeSupported = (type) => type.startsWith('audio/mp4') && supports(type);
      const canPlay = HTMLMediaElement.prototype.canPlayType;
      HTMLMediaElement.prototype.canPlayType = function (type) {
        return type.startsWith('audio/webm') ? '' : canPlay.call(this, type);
      };
    });
  const a = await aContext.newPage();
  const b = await bContext.newPage();
  for (const page of [a, b]) {
    await page.goto('http://localhost:5174');
    await expect(page.getByText(/\d+ (person|people) online/)).toBeVisible();
    await page.getByRole('checkbox').tap();
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
  }
  for (const page of [a, b])
    await expect(page.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  return { a, b, aContext, bContext };
}

async function touchHold(context, page, milliseconds) {
  const cdp = await context.newCDPSession(page);
  const box = await page
    .getByRole('button', { name: 'Record voice message', exact: true })
    .boundingBox();
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  });
  await page.waitForTimeout(milliseconds);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function noPageScroll(page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
}

test('mobile tap and hold deliver playable clips without scrolling in either orientation', async ({
  browser,
}) => {
  const { a, b, aContext } = await openPair(browser);
  await noPageScroll(a);
  await a.getByRole('button', { name: 'Record voice message', exact: true }).tap();
  await expect(b.getByText('Stranger is recording...')).toBeVisible();
  await a.waitForTimeout(650);
  await a.getByRole('button', { name: 'Stop and send voice message' }).tap();
  await expect(a.getByText('Sent', { exact: true })).toBeVisible();
  await expect(a.locator('.audio-duration')).not.toHaveText('0:00');
  await expect(b.getByRole('button', { name: "Play stranger's voice message" })).toBeVisible();
  await b.getByRole('button', { name: "Play stranger's voice message" }).tap();
  await expect(b.getByText('New', { exact: true })).toHaveCount(0);

  await a.setViewportSize({ width: 844, height: 390 });
  await noPageScroll(a);
  const mic = await a
    .getByRole('button', { name: 'Record voice message', exact: true })
    .boundingBox();
  expect(mic.y).toBeGreaterThanOrEqual(0);
  expect(mic.y + mic.height).toBeLessThanOrEqual(390);
  await touchHold(aContext, a, 550);
  await expect(a.getByText('Sent', { exact: true })).toHaveCount(2);
  await expect(b.locator('audio')).toHaveCount(2);
  await a.getByRole('button', { name: 'Record voice message', exact: true }).tap();
  await a.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(a.locator('audio')).toHaveCount(2);
  await expect(b.getByText('Stranger is recording...')).toHaveCount(0);
});

test('release while microphone is starting cancels after Next', async ({ browser }) => {
  const { a, b, aContext } = await openPair(browser);
  await a.getByRole('button', { name: 'Next', exact: true }).tap();
  await expect(b.getByRole('heading', { name: 'Stranger left', exact: true })).toBeVisible();
  await b.getByRole('button', { name: 'Find new stranger' }).tap();
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  await a.evaluate(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (...args) => {
      const stream = await original(...args);
      await new Promise((resolve) => setTimeout(resolve, 900));
      return stream;
    };
  });
  await touchHold(aContext, a, 350);
  await a.waitForTimeout(1200);
  await expect(a.getByRole('button', { name: 'Record voice message', exact: true })).toBeEnabled();
  await expect(a.getByRole('button', { name: 'Stop and send voice message' })).toHaveCount(0);
  await expect(b.getByText('Stranger is recording...')).toHaveCount(0);
  await expect(a.locator('audio')).toHaveCount(0);
  await expect(b.locator('audio')).toHaveCount(0);
});

test('a mobile MP4-only peer receives and plays AAC clips and can seek before play', async ({
  browser,
}) => {
  const { a, b } = await openPair(browser, true);
  const errors = [];
  b.on('pageerror', (error) => errors.push(error.message));
  await a.getByRole('button', { name: 'Record voice message', exact: true }).tap();
  await a.waitForTimeout(1700);
  await a.getByRole('button', { name: 'Stop and send voice message' }).tap();
  const play = b.getByRole('button', { name: "Play stranger's voice message" });
  await expect(play).toBeVisible();
  expect(
    await b
      .locator('audio')
      .evaluate(async (audio) => (await fetch(audio.src)).headers.get('content-type')),
  ).toContain('audio/mp4');
  const slider = await b.getByRole('slider', { name: 'Voice message progress' }).boundingBox();
  await b.touchscreen.tap(slider.x + slider.width * 0.4, slider.y + slider.height / 2);
  expect(await b.locator('audio').evaluate((audio) => audio.paused)).toBe(true);
  await play.tap();
  await expect(b.getByRole('button', { name: "Pause stranger's voice message" })).toBeVisible();
  await b.getByRole('button', { name: "Pause stranger's voice message" }).tap();
  await expect(play).toBeVisible();
  expect(errors).toEqual([]);
});

test('a second finger does not stop a press-and-hold recording', async ({ browser }) => {
  const { a, aContext } = await openPair(browser);
  const cdp = await aContext.newCDPSession(a);
  const box = await a
    .getByRole('button', { name: 'Record voice message', exact: true })
    .boundingBox();
  const first = { id: 0, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
  await expect(a.getByRole('button', { name: 'Stop and send voice message' })).toBeVisible();
  await a.waitForTimeout(300);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [first, { id: 1, x: first.x + 5, y: first.y + 5 }],
  });
  await expect(a.getByRole('button', { name: 'Stop and send voice message' })).toBeVisible();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(a.getByText('Sent', { exact: true })).toHaveCount(1);
  await cdp.detach();
});
