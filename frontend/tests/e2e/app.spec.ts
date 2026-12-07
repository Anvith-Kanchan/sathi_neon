import { expect, test } from '@playwright/test';

test.describe('ClearSign End-to-End Local Communication Flow', () => {
  test('loads cleanly with camera off by default, replays sample sign, confirms, and supports partner reply', async ({
    page,
  }) => {
    await page.goto('/');

    // Camera must be OFF on load
    await expect(page.getByText('CAMERA OFF')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Camera' })).toBeVisible();

    // Run Sample Replay for HELP
    const replayHelp = page.getByRole('button', { name: /Replay: HELP/i });
    await expect(replayHelp).toBeEnabled();
    await replayHelp.click();

    // Candidate panel shows HELP and requires explicit confirmation
    await expect(page.getByRole('button', { name: /Confirm & Add to Transcript/i })).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole('button', { name: /Confirm & Add to Transcript/i }).click();

    // Confirmed token appears in transcript
    await expect(page.getByLabel('Confirmed ASL gloss tokens').getByText('HELP')).toBeVisible();

    // Partner two-way reply works locally
    await page.getByPlaceholder(/Type a clear reply/i).fill('I am calling someone to assist you now.');
    await page.getByRole('button', { name: 'Display Reply' }).click();
    await expect(page.getByText('I am calling someone to assist you now.')).toBeVisible();

    // High-contrast mode toggles cleanly
    await page.getByRole('button', { name: /High Contrast/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');

    // Navigate to Vocabulary and Privacy tabs
    await page.getByRole('button', { name: 'Vocabulary (20)' }).click();
    await expect(page.getByText('Supported Isolated ASL Vocabulary (20 Core Signs)')).toBeVisible();

    await page.getByRole('button', { name: 'Privacy & Model' }).click();
    await expect(page.getByText('100% On-Device Video Processing:')).toBeVisible();
  });
});
