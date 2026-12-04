import type { Page } from '@playwright/test';

import { dollarsToCents } from '../../../src/utils/money';
import { ShopPage } from '../../../src/ui/pages/shop.page';
import { expect, test } from '../../../src/fixtures/test-fixtures';

type SortOrder = 'featured' | 'price-asc' | 'price-desc' | 'name';

type VisibleProduct = {
  name: string;
  priceCents: number;
};

const SORT_ORDERS: SortOrder[] = ['featured', 'price-asc', 'price-desc', 'name'];
const INVALID_SORT_ORDERS = ['unknown', 'price_asc', 'PRICE-ASC'];

async function getVisibleProducts(page: Page): Promise<VisibleProduct[]> {
  const cards = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
  await expect(cards.first()).toBeVisible();
  const products: VisibleProduct[] = [];

  for (let index = 0; index < (await cards.count()); index++) {
    const card = cards.nth(index);
    const name = await card.getByRole('link').first().innerText();
    const price = await card.locator('p').innerText();
    products.push({ name, priceCents: dollarsToCents(price) });
  }

  return products;
}

async function getAllVisibleProducts(page: Page, shop: ShopPage): Promise<VisibleProduct[]> {
  const products: VisibleProduct[] = [];
  let pageNumber = 1;

  while (true) {
    const currentPageProducts = await getVisibleProducts(page);
    products.push(...currentPageProducts);
    if (await shop.pagination.next.isDisabled()) {
      return products;
    }

    await shop.pagination.next.click();
    pageNumber++;
    await expect(shop.pagination.status).toHaveText(new RegExp(`^Page ${pageNumber} of \\d+$`));
    await expect.poll(async () => getVisibleProducts(page)).not.toEqual(currentPageProducts);
  }
}

function getExpectedOrder(products: VisibleProduct[], sort: SortOrder): VisibleProduct[] {
  if (sort === 'price-asc') {
    return [...products].sort((a, b) => a.priceCents - b.priceCents);
  }
  if (sort === 'price-desc') {
    return [...products].sort((a, b) => b.priceCents - a.priceCents);
  }
  if (sort === 'name') {
    return [...products].sort((a, b) => a.name.localeCompare(b.name));
  }
  return products;
}

test.describe('product sorting UI', () => {
  for (const sort of SORT_ORDERS) {
    test(`selecting ${sort} displays products in the expected order`, async ({ page }) => {
      const shop = new ShopPage(page);
      await shop.open();

      const firstPageSize = (await getVisibleProducts(page)).length;
      const defaultProducts = await getAllVisibleProducts(page, shop);
      const expectedProducts = getExpectedOrder(defaultProducts, sort);
      await shop.open();

      const sortSelect = page.getByRole('combobox', { name: 'Sort by' });
      if (sort === 'featured') {
        await sortSelect.selectOption('name');
        await expect(page).toHaveURL(/[?&]sort=name(?:&|$)/);
        await expect
          .poll(async () => getVisibleProducts(page))
          .toEqual(getExpectedOrder(defaultProducts, 'name').slice(0, firstPageSize));
      }

      await sortSelect.selectOption(sort);
      await expect(sortSelect).toHaveValue(sort);
      if (sort === 'featured') {
        await expect(page).toHaveURL(/\/shop$/);
      } else {
        await expect(page).toHaveURL(new RegExp(`[?&]sort=${sort}(?:&|$)`));
      }

      await expect
        .poll(async () => getVisibleProducts(page))
        .toEqual(expectedProducts.slice(0, firstPageSize));

      const actualProducts = await getAllVisibleProducts(page, shop);
      expect(actualProducts).toEqual(expectedProducts);
    });
  }

  for (const sort of INVALID_SORT_ORDERS) {
    test(`sort=${sort} falls back to the featured catalog`, async ({ page }) => {
      const shop = new ShopPage(page);
      await shop.open();

      const firstPageSize = (await getVisibleProducts(page)).length;
      const defaultProducts = await getAllVisibleProducts(page, shop);
      await page.goto(`/shop?sort=${encodeURIComponent(sort)}`);

      const sortSelect = page.getByRole('combobox', { name: 'Sort by' });
      await expect(sortSelect).toHaveValue('featured');
      await expect
        .poll(async () => getVisibleProducts(page))
        .toEqual(defaultProducts.slice(0, firstPageSize));

      const actualProducts = await getAllVisibleProducts(page, shop);
      expect(actualProducts).toEqual(defaultProducts);
    });
  }
});
