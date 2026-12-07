import type { APIRequestContext } from '@playwright/test';

import { assertApiErrorBody } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';

type ProductSummary = {
  slug: string;
};

type ProductList = {
  products: ProductSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type PaginationQuery = {
  page?: number | string;
  pageSize?: number | string;
};

const DEFAULT_PAGE_SIZE = 8;
const MAX_PAGE_SIZE = 50;
const PAGE_ERROR = 'page must be a positive integer';
const PAGE_SIZE_ERROR = 'pageSize must be an integer between 1 and 50';
const INVALID_PAGES = ['0', '-1', 'abc', '1.5', ''];
const INVALID_PAGE_SIZES = ['0', '-1', '51', 'abc', '1.5', ''];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductSummary(value: unknown): value is ProductSummary {
  return isRecord(value) && typeof value.slug === 'string';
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

async function getProductList(
  request: APIRequestContext,
  query: PaginationQuery = {},
): Promise<ProductList> {
  const params = new URLSearchParams();
  if (query.page !== undefined) {
    params.set('page', String(query.page));
  }
  if (query.pageSize !== undefined) {
    params.set('pageSize', String(query.pageSize));
  }
  const queryString = params.toString();
  const response = await request.get(
    queryString ? `/api/shop/products?${queryString}` : '/api/shop/products',
  );
  await expect(response, 'Loading the product list failed').toBeOK();

  const body: unknown = await response.json();
  assertProductList(body);
  return body;
}

async function expectPaginationError(
  request: APIRequestContext,
  query: string,
  expectedError: string,
): Promise<void> {
  const response = await request.get(`/api/shop/products?${query}`);
  expect(response.status()).toBe(400);

  const body: unknown = await response.json();
  assertApiErrorBody(body);
  expect(body.error).toBe(expectedError);
}

test.describe('product pagination API', () => {
  test('defaults to page 1 with the default page size', async ({ request }) => {
    const result = await getProductList(request);

    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(result.products).toHaveLength(DEFAULT_PAGE_SIZE);
    expect(result.total).toBeGreaterThan(DEFAULT_PAGE_SIZE);
    expect(result.totalPages).toBe(Math.ceil(result.total / DEFAULT_PAGE_SIZE));
  });

  test('pageSize limits results and page 2 returns the next slice', async ({ request }) => {
    const pageSize = 4;
    const allProducts = await getProductList(request, { pageSize: MAX_PAGE_SIZE });
    const firstPage = await getProductList(request, { page: 1, pageSize });
    const secondPage = await getProductList(request, { page: 2, pageSize });

    expect(firstPage.pageSize).toBe(pageSize);
    expect(firstPage.products).toHaveLength(pageSize);
    expect(secondPage.page).toBe(2);
    expect(secondPage.pageSize).toBe(pageSize);
    expect(secondPage.products).toHaveLength(pageSize);
    expect(firstPage.products.map((product) => product.slug)).toEqual(
      allProducts.products.slice(0, pageSize).map((product) => product.slug),
    );
    expect(secondPage.products.map((product) => product.slug)).toEqual(
      allProducts.products.slice(pageSize, pageSize * 2).map((product) => product.slug),
    );
  });

  test('the last page contains only the remaining products', async ({ request }) => {
    const pageSize = 4;
    const allProducts = await getProductList(request, { pageSize: MAX_PAGE_SIZE });
    const firstPage = await getProductList(request, { pageSize });
    const lastPage = await getProductList(request, {
      page: firstPage.totalPages,
      pageSize,
    });
    const firstLastPageIndex = (firstPage.totalPages - 1) * pageSize;

    expect(lastPage.page).toBe(firstPage.totalPages);
    expect(lastPage.pageSize).toBe(pageSize);
    expect(lastPage.total).toBe(firstPage.total);
    expect(lastPage.totalPages).toBe(firstPage.totalPages);
    expect(lastPage.products.map((product) => product.slug)).toEqual(
      allProducts.products.slice(firstLastPageIndex).map((product) => product.slug),
    );
  });

  test('returns an empty product list for pages beyond the last page', async ({ request }) => {
    const pageSize = 4;
    const firstPage = await getProductList(request, { pageSize });
    const requestedPage = firstPage.totalPages + 1;
    const result = await getProductList(request, { page: requestedPage, pageSize });
    const farBeyondRange = await getProductList(request, { page: 999999, pageSize });

    for (const page of [result, farBeyondRange]) {
      expect(page.products).toEqual([]);
      expect(page.pageSize).toBe(pageSize);
      expect(page.total).toBe(firstPage.total);
      expect(page.totalPages).toBe(firstPage.totalPages);
    }
    expect(result.page).toBe(requestedPage);
    expect(farBeyondRange.page).toBe(999999);
  });

  for (const pageSize of [1, MAX_PAGE_SIZE]) {
    test(`accepts the pageSize boundary ${pageSize}`, async ({ request }) => {
      const result = await getProductList(request, { pageSize });

      expect(result.pageSize).toBe(pageSize);
      expect(result.products).toHaveLength(Math.min(pageSize, result.total));
      expect(result.totalPages).toBe(Math.ceil(result.total / pageSize));
    });
  }

  for (const page of INVALID_PAGES) {
    test(`rejects page=${page || '(empty)'}`, async ({ request }) => {
      await expectPaginationError(request, `page=${encodeURIComponent(page)}`, PAGE_ERROR);
    });
  }

  for (const pageSize of INVALID_PAGE_SIZES) {
    test(`rejects pageSize=${pageSize || '(empty)'}`, async ({ request }) => {
      await expectPaginationError(
        request,
        `pageSize=${encodeURIComponent(pageSize)}`,
        PAGE_SIZE_ERROR,
      );
    });
  }
});
