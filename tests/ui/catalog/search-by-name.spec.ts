import { expect, test } from '../../../src/fixtures/test-fixtures';
import { ShopPage } from '../../../src/ui/pages/shop.page';

test('searches products by a case-insensitive partial name', async ({ page }) => {
  const shop = new ShopPage(page);
  await shop.open();

  const searchBox = page.getByRole('searchbox', { name: 'Search products' });
  await searchBox.fill('OMP');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(/[?&]q=OMP(?:&|$)/);
  await expect(page.getByText('Results for "OMP"')).toBeVisible();
  await expect(shop.product('Compact HD TV').root).toBeVisible();
});

test('shows no-products state when no name matches', async ({ page }) => {
  const shop = new ShopPage(page);
  await shop.open();

  await page.getByRole('searchbox', { name: 'Search products' }).fill('zzz-no-match');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page).toHaveURL(/[?&]q=zzz-no-match(?:&|$)/);
  await expect(page.getByText('0 products')).toBeVisible();
  await expect(page.getByText('No products match your search.')).toBeVisible();
  await expect(shop.product('Compact HD TV').root).toHaveCount(0);
});
