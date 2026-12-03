import { expect, test } from '../../../src/fixtures/test-fixtures';

test('q matches product names by case-insensitive partial word', async ({ shopApi }) => {
  const lowercaseResponse = await shopApi.getProducts('omp');
  await expect(lowercaseResponse, 'Lowercase product search failed').toBeOK();

  const uppercaseResponse = await shopApi.getProducts('OMP');
  await expect(uppercaseResponse, 'Uppercase product search failed').toBeOK();

  const lowercaseBody = (await lowercaseResponse.json()) as { products: unknown[] };
  const uppercaseBody = (await uppercaseResponse.json()) as { products: unknown[] };

  // izbrishi console.log('Product search results:', lowercaseBody.products);

  expect(Array.isArray(lowercaseBody.products), 'Search should return a products array').toBe(true);
  expect(Array.isArray(uppercaseBody.products), 'Search should return a products array').toBe(true);
  expect(lowercaseBody.products).toEqual(uppercaseBody.products);
  expect(lowercaseBody.products.length).toBeGreaterThan(0);
  expect(lowercaseBody.products).toEqual(
    expect.arrayContaining([expect.objectContaining({ name: 'Compact HD TV' })]),
  );
});

test('q returns an empty product list when no name matches', async ({ shopApi }) => {
  const response = await shopApi.getProducts('zzz-no-match');
  await expect(response, 'Product search failed').toBeOK();

  const body = (await response.json()) as {
    products: unknown[];
    total: number;
  };

  expect(body.products).toEqual([]);
  expect(body.total).toBe(0);
});
