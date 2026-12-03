import { createServer } from 'node:http';

import type { APIRequestContext, APIResponse } from '@playwright/test';

import { assertApiErrorBody } from '../../../src/api/schemas/product.schema';
import { ShopApiClient } from '../../../src/api/clients/shop-api.client';
import { expect, test } from '../../../src/fixtures/test-fixtures';

type ProductSummary = {
  slug: string;
  name: string;
  category: string;
  image: string;
  priceCents: number;
  stock: number;
  hasOptions: boolean;
};

type ProductList = {
  products: ProductSummary[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductSummary(value: unknown): value is ProductSummary {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.category === 'string' &&
    typeof value.image === 'string' &&
    typeof value.priceCents === 'number' &&
    typeof value.stock === 'number' &&
    typeof value.hasOptions === 'boolean'
  );
}

function assertProductList(value: unknown): asserts value is ProductList {
  if (
    !isRecord(value) ||
    !Array.isArray(value.products) ||
    !value.products.every(isProductSummary)
  ) {
    throw new Error('The response is not a valid product list.');
  }
}

async function getMockedProductsResponse(
  request: APIRequestContext,
  status: number,
  body: unknown,
): Promise<APIResponse> {
  const server = createServer((_request, response) => {
    response.writeHead(status, {
      'Content-Type': 'application/json',
      Connection: 'close',
    });
    response.end(JSON.stringify(body));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    throw new Error('The mock products server did not start on a TCP port.');
  }

  try {
    const shopApi = new ShopApiClient(request, `http://127.0.0.1:${address.port}`);
    return await shopApi.getProducts();
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('lists products with a valid schema', async ({ shopApi }) => {
  const response = await shopApi.getProducts();
  await expect(response, 'Listing products failed').toBeOK();
  expect(response.status()).toBe(200);

  const body: unknown = await response.json();
  assertProductList(body);

  expect(body.products.length, 'The products list should not be empty').toBeGreaterThan(0);
});

test.describe('negative scenarios', () => {
  // These cases cover unsuccessful status codes, malformed product lists, and missing products.
  test('does not treat a non-200 products response as successful', async ({ request }) => {
    const response = await getMockedProductsResponse(request, 503, {
      error: 'Service unavailable',
    });

    expect(response.status()).toBe(503);
    expect(response.ok()).toBe(false);
  });

  test('rejects a 200 response with an invalid product-list schema', async ({ request }) => {
    const response = await getMockedProductsResponse(request, 200, {
      products: [{ slug: 'invalid-product' }],
    });
    expect(response.status()).toBe(200);

    const body: unknown = await response.json();
    expect(() => assertProductList(body)).toThrow('The response is not a valid product list.');
  });

  test('returns not found for an unknown product', async ({ shopApi }) => {
    const response = await shopApi.getProductBySlug('does-not-exist');

    expect(response.status()).toBe(404);

    const body: unknown = await response.json();
    assertApiErrorBody(body);
    expect(body.error).toBe('Product not found');
  });
});
