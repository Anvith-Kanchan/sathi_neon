import { test } from '@playwright/test';

test('capture desktop and mobile UI screenshots for documentation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: '../docs/assets/ui_desktop_translator.png', fullPage: true });

  await page.getByRole('button', { name: /High Contrast/i }).click();
  await page.screenshot({ path: '../docs/assets/ui_desktop_high_contrast.png', fullPage: true });
  await page.getByRole('button', { name: /Standard Contrast/i }).click();

  await page.getByRole('button', { name: 'Vocabulary (20)' }).click();
  await page.screenshot({ path: '../docs/assets/ui_vocabulary_catalog.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Live Translator' }).click();
  await page.screenshot({ path: '../docs/assets/ui_mobile_translator.png', fullPage: true });
});
