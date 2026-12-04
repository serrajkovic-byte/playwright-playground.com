import { assertApiErrorBody } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';

test('category returns only products in the requested category', async ({ request }) => {
  const response = await request.get('/api/shop/products?category=audio');
  await expect(response, 'Audio category search failed').toBeOK();

  const body = (await response.json()) as {
    products: { category: string }[];
    total: number;
  };

  expect(body.products.length).toBeGreaterThan(0);
  expect(body.total).toBe(body.products.length);
  expect(body.products.every((product) => product.category === 'audio')).toBe(true);
});

test('category returns an error for an unknown category', async ({ request }) => {
  const response = await request.get('/api/shop/products?category=unknown-category');

  expect(response.status()).toBe(400);

  const body: unknown = await response.json();
  assertApiErrorBody(body);
  expect(body.error).toBe('Unknown category');
});
