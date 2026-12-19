import { test, expect } from '@playwright/test';
import { join } from 'node:path';

const screenshotPath = (name) =>
  process.env.HELLOSTRANGER_SCREENSHOT_DIR
    ? join(process.env.HELLOSTRANGER_SCREENSHOT_DIR, name)
    : test.info().outputPath(name);

async function start(page) {
  await page.goto('/');
  await expect(page.getByText(/\d+ (person|people) online/)).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
}

test('two real clients exchange a playable voice clip and next isolates the session', async ({
  browser,
}) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const a = await contextA.newPage();
  const b = await contextB.newPage();
  const errors = [];
  for (const page of [a, b]) page.on('pageerror', (error) => errors.push(error.message));
  await start(a);
  await expect(a.getByRole('heading', { name: 'Finding a stranger...' })).toBeVisible();
  await start(b);
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  await expect(b.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  const mic = a.getByRole('button', { name: 'Record voice message', exact: true });
  await mic.click();
  await expect(a.getByRole('button', { name: 'Stop and send voice message' })).toBeVisible();
  await expect(b.getByText('Stranger is recording...')).toBeVisible();
  // Enough genuine MediaRecorder data to validate the container and play it.
  await a.waitForTimeout(1200);
  await a.getByRole('button', { name: 'Stop and send voice message' }).click();
  await expect(b.getByRole('button', { name: "Play stranger's voice message" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(a.getByText('Sent', { exact: true })).toBeVisible();
  await expect(b.getByText('New', { exact: true })).toBeVisible();
  expect(await b.locator('audio').evaluate((audio) => audio.paused)).toBe(true);
  await b.getByRole('button', { name: "Play stranger's voice message" }).click();
  await expect(b.getByRole('button', { name: "Pause stranger's voice message" })).toBeVisible();
  await expect(b.getByText('New', { exact: true })).toHaveCount(0);
  await a.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(a.getByRole('heading', { name: 'Finding a stranger...' })).toBeVisible();
  await expect(b.getByRole('heading', { name: 'Stranger left', exact: true })).toBeVisible();
  await expect(a.locator('audio')).toHaveCount(0);
  await expect(b.locator('audio')).toHaveCount(0);
  await b.getByRole('button', { name: 'Find new stranger' }).click();
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  await b.getByRole('button', { name: 'Report stranger' }).click();
  await expect(b.getByRole('dialog')).toBeVisible();
  await b.getByRole('radio', { name: 'Hate or discrimination' }).check();
  await b.getByRole('button', { name: 'Report & leave' }).click();
  await expect(b.getByText('Report submitted. The conversation has ended.')).toBeVisible();
  await expect(a.getByText('This conversation was ended after a report.')).toBeVisible();
  expect(errors).toEqual([]);
  await contextA.close();
  await contextB.close();
});

test('landing is age gated, responsive and legal routes work', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/\d+ (person|people) online/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.screenshot({ path: screenshotPath('hellostranger-desktop.png'), fullPage: true });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= window.innerWidth &&
          document.documentElement.scrollHeight <= window.innerHeight + 1,
      ),
      `${width} × ${height} should fit on one screen`,
    ).toBe(true);
  }
  await page.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
  await page.getByRole('checkbox').uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: screenshotPath('hellostranger-mobile.png'), fullPage: true });
  await page.getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your privacy.' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'A kind space, together.' })).toBeVisible();
});

test('an unreachable relay has inline recovery and retry restores Start', async ({ page }) => {
  await page.route('**/socket.io/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByText('Couldn’t connect.')).toBeVisible();
  await expect(page.locator('.error-banner')).toHaveCount(0);
  await page.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  await page.unroute('**/socket.io/**');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText(/\d+ (person|people) online/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
});

test('an unconfigured production build never tries a visitor’s localhost', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('http://localhost:4175');
  await expect(page.getByRole('button', { name: 'Chat unavailable' })).toBeDisabled();
  await expect(
    page.getByText('Chat is currently unavailable. Please check back later.'),
  ).toBeVisible();
  await expect(page.locator('.error-banner')).toHaveCount(0);
  expect(
    requests.filter((url) => url.includes('localhost:3001') || url.includes('/socket.io')),
  ).toEqual([]);
  await page.screenshot({ path: screenshotPath('hellostranger-offline.png'), fullPage: true });
});

test('microphone denial provides recovery instructions', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('Denied by browser', 'NotAllowedError');
    };
  });
  await start(page);
  await expect(page.getByRole('heading', { name: 'We need your microphone.' })).toBeVisible();
  await page.getByText('Microphone settings', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'How to enable your microphone' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try microphone again' })).toBeVisible();
});

test('hold recording sends on release, cancel discards and End clears both peers', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await context.newPage();
  const b = await context.newPage();
  await start(a);
  await start(b);
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  const box = await a
    .getByRole('button', { name: 'Record voice message', exact: true })
    .boundingBox();
  await a.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await a.mouse.down();
  await expect(b.getByText('Stranger is recording...')).toBeVisible();
  await a.waitForTimeout(700);
  await a.mouse.up();
  await expect(a.getByText('Sent', { exact: true })).toBeVisible({ timeout: 15_000 });
  await a.getByRole('button', { name: 'Record voice message', exact: true }).click();
  await expect(a.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await a.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(b.getByText('Stranger is recording...')).toHaveCount(0);
  await expect(a.locator('audio')).toHaveCount(1);
  await expect(b.locator('audio')).toHaveCount(1);
  expect(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await a.screenshot({ path: screenshotPath('hellostranger-chat-mobile.png'), fullPage: true });
  await a.getByRole('button', { name: 'End conversation' }).click();
  await expect(a.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(b.getByRole('heading', { name: 'Stranger left', exact: true })).toBeVisible();
  await expect(a.locator('audio')).toHaveCount(0);
  await expect(b.locator('audio')).toHaveCount(0);
  await context.close();
});

test('the negotiated MP4 fallback records, sends and plays after a tap', async ({ browser }) => {
  const context = await browser.newContext();
  // Exercise the Safari format path using Chrome's real AAC encoder.
  await context.addInitScript(() => {
    const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = (type) => type.startsWith('audio/mp4') && supports(type);
  });
  const a = await context.newPage();
  const b = await context.newPage();
  await start(a);
  await start(b);
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  await a.getByRole('button', { name: 'Record voice message', exact: true }).click();
  await a.waitForTimeout(900);
  await a.getByRole('button', { name: 'Stop and send voice message' }).click();
  const play = b.getByRole('button', { name: "Play stranger's voice message" });
  await expect(play).toBeVisible({ timeout: 15_000 });
  expect(
    await b
      .locator('audio')
      .evaluate(async (audio) => (await fetch(audio.src)).headers.get('content-type')),
  ).toContain('audio/mp4');
  await play.click();
  await expect(b.getByRole('button', { name: "Pause stranger's voice message" })).toBeVisible();
  await context.close();
});

test('recording automatically stops at the 60-second timer limit', async ({ browser }) => {
  test.setTimeout(85_000);
  const context = await browser.newContext();
  const a = await context.newPage();
  const b = await context.newPage();
  await start(a);
  await start(b);
  await expect(a.getByRole('heading', { name: 'A new stranger', exact: true })).toBeVisible();
  await a.getByRole('button', { name: 'Record voice message', exact: true }).click();
  await expect(a.getByRole('button', { name: 'Stop and send voice message' })).toBeVisible();
  // Use real time: a fake clock would also expire Socket.IO's network heartbeat.
  await expect(a.getByRole('button', { name: 'Record voice message', exact: true })).toBeVisible({
    timeout: 70_000,
  });
  await expect(b.getByRole('button', { name: "Play stranger's voice message" })).toBeVisible({
    timeout: 15_000,
  });
  await context.close();
});
