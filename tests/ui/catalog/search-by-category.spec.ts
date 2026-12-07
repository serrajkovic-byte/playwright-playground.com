import { expect, test } from '../../../src/fixtures/test-fixtures';
import { ShopPage } from '../../../src/ui/pages/shop.page';

test('filters the catalog to the selected category', async ({ page }) => {
  const shop = new ShopPage(page);
  await shop.open();

  await page.getByRole('link', { name: 'Audio', exact: true }).click();

  await expect(page).toHaveURL(/[?&]category=audio(?:&|$)/);
  await expect(page.getByRole('heading', { name: 'Audio', exact: true })).toBeVisible();

  const products = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
  await expect(products).toHaveCount(3);
  await expect(shop.product('Pulse Wireless Headphones').root).toBeVisible();
  await expect(shop.product('Echo Bluetooth Speaker').root).toBeVisible();
  await expect(shop.product('Cinema Soundbar').root).toBeVisible();
  await expect(shop.product('Compact HD TV').root).toHaveCount(0);
});

test('shows a not-found state for an unknown category and allows returning to all products', async ({
  page,
}) => {
  await page.goto('/shop?category=unknown-category');

  await expect(page.getByRole('heading', { name: 'Category not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to all products' }).click();

  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole('heading', { name: 'All products' })).toBeVisible();
  await expect(page.getByText('21 products')).toBeVisible();
});
