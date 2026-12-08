import type { APIRequestContext } from '@playwright/test';

import { assertApiErrorBody } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';

type ProductSummary = {
  slug: string;
  name: string;
  category: string;
  priceCents: number;
};

type ProductList = {
  products: ProductSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const SEARCH_TERM = 'a';
const CATEGORY = 'audio';
const PAGE_SIZE = 2;

function combinedQuery(page: number, sort: 'name' | 'price-asc' | 'price-desc' = 'name') {
  return new URLSearchParams({
    q: SEARCH_TERM,
    category: CATEGORY,
    sort,
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
}

async function getProductList(
  request: APIRequestContext,
  params: URLSearchParams,
): Promise<ProductList> {
  const response = await request.get(`/api/shop/products?${params.toString()}`);
  await expect(response, 'Loading filtered products failed').toBeOK();
  return (await response.json()) as ProductList;
}

async function getAllCombinedProducts(
  request: APIRequestContext,
  sort: 'price-asc' | 'price-desc',
): Promise<ProductSummary[]> {
  const firstPage = await getProductList(request, combinedQuery(1, sort));
  const products = [...firstPage.products];

  for (let page = 2; page <= firstPage.totalPages; page++) {
    const result = await getProductList(request, combinedQuery(page, sort));
    expect(result.total).toBe(firstPage.total);
    expect(result.totalPages).toBe(firstPage.totalPages);
    products.push(...result.products);
  }

  expect(products).toHaveLength(firstPage.total);
  return products;
}

async function expectCombinedError(
  request: APIRequestContext,
  params: URLSearchParams,
  expectedError: string,
): Promise<void> {
  const response = await request.get(`/api/shop/products?${params.toString()}`);
  expect(response.status()).toBe(400);

  const body: unknown = await response.json();
  assertApiErrorBody(body);
  expect(body.error).toBe(expectedError);
}

test.describe('combined product search API', () => {
  test('combines q, category, sort, and pagination', async ({ request }) => {
    const baselineParams = new URLSearchParams({
      q: SEARCH_TERM,
      category: CATEGORY,
      pageSize: '50',
    });
    const baseline = await getProductList(request, baselineParams);
    const expectedProducts = [...baseline.products].sort((a, b) => a.name.localeCompare(b.name));
    const firstPage = await getProductList(request, combinedQuery(1));
    const pages = [firstPage];

    expect(firstPage.page).toBe(1);
    expect(firstPage.pageSize).toBe(PAGE_SIZE);
    expect(firstPage.total).toBe(baseline.total);
    expect(firstPage.total).toBeGreaterThan(PAGE_SIZE);
    expect(firstPage.totalPages).toBe(Math.ceil(firstPage.total / PAGE_SIZE));

    for (let page = 2; page <= firstPage.totalPages; page++) {
      const result = await getProductList(request, combinedQuery(page));
      expect(result.page).toBe(page);
      expect(result.pageSize).toBe(PAGE_SIZE);
      expect(result.total).toBe(firstPage.total);
      expect(result.totalPages).toBe(firstPage.totalPages);
      pages.push(result);
    }

    const products = pages.flatMap((result) => result.products);
    expect(products).toHaveLength(firstPage.total);
    expect(products.map((product) => product.slug)).toEqual(
      expectedProducts.map((product) => product.slug),
    );
    expect(products.every((product) => product.category === CATEGORY)).toBe(true);
    expect(
      products.every((product) =>
        product.name.toLocaleLowerCase().includes(SEARCH_TERM.toLocaleLowerCase()),
      ),
    ).toBe(true);
  });

  for (const sort of ['price-asc', 'price-desc'] as const) {
    test(`combines q and category with sort=${sort} across pages`, async ({ request }) => {
      const baselineParams = new URLSearchParams({
        q: SEARCH_TERM,
        category: CATEGORY,
        pageSize: '50',
      });
      const baseline = await getProductList(request, baselineParams);
      const expectedProducts = [...baseline.products].sort((a, b) =>
        sort === 'price-asc' ? a.priceCents - b.priceCents : b.priceCents - a.priceCents,
      );
      const products = await getAllCombinedProducts(request, sort);

      expect(products.map((product) => product.slug)).toEqual(
        expectedProducts.map((product) => product.slug),
      );
    });
  }

  test('returns an empty list when no product matches the combined filters', async ({
    request,
  }) => {
    const params = combinedQuery(1);
    params.set('q', 'no-matching-product');

    const result = await getProductList(request, params);

    expect(result.products).toEqual([]);
    expect(result.total).toBe(0);
  });

  test('rejects an unknown category in a combined query', async ({ request }) => {
    const params = combinedQuery(1);
    params.set('category', 'unknown-category');

    await expectCombinedError(request, params, 'Unknown category');
  });
});
