import { test, expect } from '@playwright/test';

test('does not expose live-stream viewing in the app', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'MasterWhats ao vivo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Transmissões ao Vivo' })).toHaveCount(0);
  await expect(page.locator('.livestream-panel, .livestream-call')).toHaveCount(0);
});
