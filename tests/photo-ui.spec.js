import { test, expect } from '@playwright/test';

test('mobile text composer still sends and photo sharing requires consent', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ['microphone'],
  });
  try {
    const [a, b] = await Promise.all([context.newPage(), context.newPage()]);
    for (const page of [a, b]) {
      await page.goto('http://localhost:5174/');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Start', exact: true }).click();
    }
    await expect(a.getByRole('log')).toBeVisible();
    await expect(b.getByRole('log')).toBeVisible();
    await a.getByRole('textbox', { name: 'Text message' }).fill('Hello from mobile');
    await a.getByRole('button', { name: 'Send text message' }).click();
    await b.bringToFront();
    await expect(b.getByText('Hello from mobile', { exact: true })).toBeVisible();
    await expect(a.getByText('Seen', { exact: true })).toBeVisible();
    await a.getByRole('button', { name: 'Photo options' }).click();
    await a.getByRole('button', { name: 'Enable photos' }).click();
    await expect(a.getByText('Waiting for everyone (1/2)')).toBeVisible();
    await b.getByRole('button', { name: 'Photo sharing requested' }).click();
    await expect(b.getByText('Your IP address may be visible', { exact: false })).toBeVisible();
    await expect(b.getByRole('button', { name: 'Choose photo' })).toHaveCount(0);
    for (const page of [a, b]) expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await a.getByRole('button', { name: 'End conversation' }).click();
    await expect(a.getByRole('checkbox')).toBeVisible();
    await expect(b.getByText('Stranger left', { exact: true }).first()).toBeVisible();
  } finally { await context.close(); }
});
