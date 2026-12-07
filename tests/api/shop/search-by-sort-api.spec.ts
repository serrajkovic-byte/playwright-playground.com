import type { APIRequestContext, APIResponse } from '@playwright/test';

import { assertApiErrorBody } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';

type SortOrder = 'featured' | 'price-asc' | 'price-desc' | 'name';

type ProductSummary = {
  slug: string;
  name: string;
  priceCents: number;
};

type ProductList = {
  products: ProductSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const SORT_ORDERS: SortOrder[] = ['featured', 'price-asc', 'price-desc', 'name'];
const INVALID_SORT_ORDERS = ['unknown', 'price_asc', 'PRICE-ASC'];
const INVALID_SORT_ERROR = 'sort must be featured, price-asc, price-desc or name';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductSummary(value: unknown): value is ProductSummary {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.priceCents === 'number' &&
    Number.isFinite(value.priceCents)
  );
}

function assertProductList(value: unknown): asserts value is ProductList {
  if (
    !isRecord(value) ||
    !Array.isArray(value.products) ||
    !value.products.every(isProductSummary) ||
    !Number.isInteger(value.page) ||
    !Number.isInteger(value.pageSize) ||
    !Number.isInteger(value.total) ||
    !Number.isInteger(value.totalPages)
  ) {
    throw new Error('The response is not a valid paginated product list.');
  }
}

async function getProductsPage(
  request: APIRequestContext,
  page: number,
  sort?: SortOrder,
): Promise<ProductList> {
  const params = new URLSearchParams({ page: String(page) });
  if (sort) {
    params.set('sort', sort);
  }

  const response = await request.get(`/api/shop/products?${params.toString()}`);
  await expect(response, `Loading products page ${page} failed`).toBeOK();

  const body: unknown = await response.json();
  assertProductList(body);
  expect(body.page).toBe(page);
  return body;
}

async function getAllProducts(
  request: APIRequestContext,
  sort?: SortOrder,
): Promise<ProductSummary[]> {
  const firstPage = await getProductsPage(request, 1, sort);
  const products = [...firstPage.products];

  for (let page = 2; page <= firstPage.totalPages; page++) {
    const result = await getProductsPage(request, page, sort);
    expect(result.total).toBe(firstPage.total);
    expect(result.totalPages).toBe(firstPage.totalPages);
    products.push(...result.products);
  }

  expect(products).toHaveLength(firstPage.total);
  return products;
}

test.describe('product sorting API', () => {
  for (const sort of SORT_ORDERS) {
    test(`sort=${sort} returns products in the expected order`, async ({ request }) => {
      const products = await getAllProducts(request, sort);
      const defaultProducts = await getAllProducts(request);
      const slugs = products.map((product) => product.slug);
      const expectedSlugs = defaultProducts.map((product) => product.slug);

      expect(new Set(slugs).size).toBe(slugs.length);
      expect([...slugs].sort()).toEqual([...expectedSlugs].sort());

      if (sort === 'featured') {
        expect(slugs).toEqual(expectedSlugs);
      } else if (sort === 'price-asc') {
        const prices = products.map((product) => product.priceCents);
        expect(prices).toEqual([...prices].sort((a, b) => a - b));
      } else if (sort === 'price-desc') {
        const prices = products.map((product) => product.priceCents);
        expect(prices).toEqual([...prices].sort((a, b) => b - a));
      } else {
        const names = products.map((product) => product.name);
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      }
    });
  }

  for (const sort of INVALID_SORT_ORDERS) {
    test(`sort=${sort} returns a validation error`, async ({ request }) => {
      const response: APIResponse = await request.get(
        `/api/shop/products?sort=${encodeURIComponent(sort)}`,
      );

      expect(response.status()).toBe(400);
      const body: unknown = await response.json();
      assertApiErrorBody(body);
      expect(body.error).toBe(INVALID_SORT_ERROR);
    });
  }
});
