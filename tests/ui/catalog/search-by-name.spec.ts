import { expect, test } from '@playwright/test';

test('searches products by a case-insensitive partial name', async ({ page }) => {
  await page.goto('/shop');

  const searchBox = page.getByRole('searchbox', { name: 'Search products' });
  await searchBox.fill('hd');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(/[?&]q=hd(?:&|$)/);
  await expect(page.getByText('Results for "hd"')).toBeVisible();
  await expect(page.getByText('3 products')).toBeVisible();
  await expect(page.getByText('Compact HD TV', { exact: true })).toBeVisible();
  await expect(page.getByText('ClearView 27 Monitor', { exact: true })).toBeVisible();
  await expect(page.getByText('USB-C Hub 7-in-1', { exact: true })).toBeVisible();
});

test('shows no-products state when no name matches', async ({ page }) => {
  await page.goto('/shop');

  await page.getByRole('searchbox', { name: 'Search products' }).fill('zzz-no-match');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(/[?&]q=zzz-no-match(?:&|$)/);
  await expect(page.getByText('0 products')).toBeVisible();
  await expect(page.getByText('No products match your search.')).toBeVisible();
});