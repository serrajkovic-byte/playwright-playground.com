import { expect, test } from '@playwright/test';

test(
  'shop page displays the Audio category',
  { tag: '@smoke' },
  async ({ page }) => {
    await page.goto('/shop');

    await expect(page.getByRole('link', { name: 'Audio' })).toBeVisible();
  },
);
