import { test, expect } from '@playwright/test';

test('media library lists document and link messages and opens their chats', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/');
  const isMobile = page.viewportSize().width <= 600;
  const mediaButton = isMobile
    ? page.locator('.sidebar-bottom-tab[data-tab="media"]')
    : page.locator('.nav-rail-btn[aria-label="Mídias"]');
  await mediaButton.click();
  await expect(page.locator('.media-panel')).toBeVisible();

  await page.locator('.media-tab[data-tab="document"]').click();
  const documentRow = page.locator('.media-record-row').first();
  await expect(documentRow).toBeVisible({ timeout: 180000 });
  await expect(documentRow.locator('.media-record-title')).not.toBeEmpty();

  await page.locator('.media-tab[data-tab="location"]').click();
  const locationRow = page.locator('.media-record-row').first();
  await expect(locationRow).toBeVisible({ timeout: 180000 });
  await expect(locationRow.locator('.media-record-title')).not.toBeEmpty();

  await page.locator('.media-tab[data-tab="link"]').click();
  const linkMessage = page.locator('.media-link-message').first();
  await expect(linkMessage).toBeVisible({ timeout: 180000 });
  await expect(linkMessage.locator('.media-link-message-origin')).toContainText(' > ');
  await expect(linkMessage.locator('.chat-link-card')).toBeVisible();
  await linkMessage.locator('.media-link-message-origin').click();

  await expect(page).toHaveURL(/#\/chat\/[^/]+\/msg\/\d+$/);
  await page.locator('.chat-header-info-wrapper').click();
  const contactInfo = page.locator('.contact-info-drawer');
  await expect(contactInfo).toBeVisible();
  await contactInfo.locator('.contact-info-action-item', {
    hasText: 'Mídias, links, documentos e localizações',
  }).click();
  const contactMedia = page.locator('.media-panel--contact');
  await expect(contactMedia).toBeVisible();
  await expect(contactMedia.locator('.media-link-message').first()).toBeVisible();
});
