import { expect, test } from '../../../src/fixtures/test';

test('lists products with a valid schema', async ({ request }) => {
  const response = await request.get('/api/shop/products');
  await expect(response, 'Listing products failed').toBeOK();
  expect(response.status()).toBe(200);

  const body: unknown = await response.json();
  expect(body).toEqual(expect.objectContaining({ products: expect.any(Array) }));

  if (typeof body !== 'object' || body === null || !('products' in body)) {
    throw new Error('The products response should contain a products array.');
  }

  if (!Array.isArray(body.products)) {
    throw new Error('The products response should contain a products array.');
  }

  const products: unknown[] = body.products;
  expect(products.length, 'The products list should not be empty').toBeGreaterThan(0);

  for (const product of products) {
    expect(product).toEqual(
      expect.objectContaining({
        slug: expect.any(String),
        name: expect.any(String),
        category: expect.any(String),
        image: expect.any(String),
        priceCents: expect.any(Number),
        stock: expect.any(Number),
        hasOptions: expect.any(Boolean),
      }),
    );
  }
});
