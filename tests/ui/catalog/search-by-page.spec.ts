import type { Page } from '@playwright/test';

import { ShopPage } from '../../../src/ui/pages/shop.page';
import { expect, test } from '../../../src/fixtures/test-fixtures';

const DEFAULT_PAGE_SIZE = 8;
const INVALID_PAGES = ['0', '-1', 'abc', '1.5', ''];

async function getVisibleProducts(page: Page): Promise<string[]> {
  const cards = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
  await expect(cards.first()).toBeVisible();

  const names: string[] = [];
  for (let index = 0; index < (await cards.count()); index++) {
    names.push(await cards.nth(index).getByRole('link').first().innerText());
  }
  return names;
}

async function goToNextPage(page: Page, shop: ShopPage, pageNumber: number): Promise<void> {
  const currentProducts = await getVisibleProducts(page);

  await shop.pagination.next.click();
  await expect(shop.pagination.status).toHaveText(new RegExp(`^Page ${pageNumber} of \\d+$`));
  await expect(page).toHaveURL(new RegExp(`[?&]page=${pageNumber}(?:&|$)`));
  await expect.poll(async () => getVisibleProducts(page)).not.toEqual(currentProducts);
}

test.describe('product pagination UI', () => {
  test('starts on page 1 with the default number of products', async ({ page }) => {
    const shop = new ShopPage(page);
    await shop.open();

    await expect(shop.pagination.status).toHaveText(/^Page 1 of \d+$/);
    await expect(shop.pagination.previous).toBeDisabled();
    await expect(shop.pagination.next).toBeEnabled();
    expect(await getVisibleProducts(page)).toHaveLength(DEFAULT_PAGE_SIZE);
  });

  test('Next and Previous move between pages and update the displayed products', async ({
    page,
  }) => {
    const shop = new ShopPage(page);
    await shop.open();

    const firstPageProducts = await getVisibleProducts(page);
    await goToNextPage(page, shop, 2);
    const secondPageProducts = await getVisibleProducts(page);

    expect(secondPageProducts).toHaveLength(DEFAULT_PAGE_SIZE);
    expect(secondPageProducts).not.toEqual(firstPageProducts);

    await shop.pagination.previous.click();
    await expect(shop.pagination.status).toHaveText(/^Page 1 of \d+$/);
    await expect.poll(async () => getVisibleProducts(page)).toEqual(firstPageProducts);
  });

  test('loads page 2 when opened directly by its URL', async ({ page }) => {
    const shop = new ShopPage(page);
    await page.goto('/shop?page=2');

    await expect(shop.pagination.status).toHaveText(/^Page 2 of \d+$/);
    await expect(shop.pagination.previous).toBeEnabled();
    await expect(shop.pagination.next).toBeEnabled();
    expect(await getVisibleProducts(page)).toHaveLength(DEFAULT_PAGE_SIZE);
  });

  test('the last page contains the remaining products and disables Next', async ({
    page,
    request,
  }) => {
    const response = await request.get('/api/shop/products');
    await expect(response, 'Loading the product list failed').toBeOK();
    const { total, totalPages } = (await response.json()) as {
      total: number;
      totalPages: number;
    };
    const shop = new ShopPage(page);
    await shop.open();

    for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
      await goToNextPage(page, shop, pageNumber);
    }

    await expect(shop.pagination.next).toBeDisabled();
    await expect(shop.pagination.previous).toBeEnabled();
    expect(await getVisibleProducts(page)).toHaveLength(
      total - (totalPages - 1) * DEFAULT_PAGE_SIZE,
    );
  });

  test('an out-of-range page shows an empty state and offers a way back', async ({
    page,
    request,
  }) => {
    const response = await request.get('/api/shop/products');
    await expect(response, 'Loading the product list failed').toBeOK();
    const { totalPages } = (await response.json()) as { totalPages: number };
    const shop = new ShopPage(page);
    await page.goto(`/shop?page=${totalPages + 1}`);

    await expect(page.getByText('There are no products on this page.')).toBeVisible();
    await page.getByRole('button', { name: 'Go to the first page' }).click();

    await expect(page).toHaveURL(/\/shop$/);
    await expect(shop.pagination.status).toHaveText(/^Page 1 of \d+$/);
    expect(await getVisibleProducts(page)).toHaveLength(DEFAULT_PAGE_SIZE);
  });

  for (const pageValue of INVALID_PAGES) {
    test(`invalid page=${pageValue || '(empty)'} falls back to page 1`, async ({ page }) => {
      const shop = new ShopPage(page);
      await page.goto(`/shop?page=${encodeURIComponent(pageValue)}`);

      await expect(shop.pagination.status).toHaveText(/^Page 1 of \d+$/);
      await expect(shop.pagination.previous).toBeDisabled();
      const products = await getVisibleProducts(page);
      expect(products).toHaveLength(DEFAULT_PAGE_SIZE);
      expect(products[0]).toBe('Aurora 4K TV');
    });
  }
});
