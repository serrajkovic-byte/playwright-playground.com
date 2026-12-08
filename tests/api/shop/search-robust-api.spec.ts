import { performance } from 'node:perf_hooks';
import type { APIRequestContext } from '@playwright/test';

import { expect, test } from '../../../src/fixtures/test-fixtures';

type ProductSearchResponse = {
  products: { slug: string }[];
  total: number;
};

async function searchProducts(
  request: APIRequestContext,
  query: string,
): Promise<ProductSearchResponse> {
  const params = new URLSearchParams({ q: query });
  const response = await request.get(`/api/shop/products?${params.toString()}`);
  await expect(response, 'Searching products failed').toBeOK();
  return (await response.json()) as ProductSearchResponse;
}

test.describe('robust product search API', () => {
  test('handles special characters as part of the search term', async ({ request }) => {
    const result = await searchProducts(request, `no-match & + % ? # / " ' é`);

    expect(result.products).toEqual([]);
    expect(result.total).toBe(0);
  });

  test('handles a very long search term without failing', async ({ request }) => {
    const params = new URLSearchParams({ q: 'x'.repeat(2048) });
    const startedAt = performance.now();
    const response = await request.get(`/api/shop/products?${params.toString()}`);
    const responseTimeMs = performance.now() - startedAt;

    await expect(response, 'Searching with a long query failed').toBeOK();
    expect(responseTimeMs, 'Long-query response exceeded 5 seconds').toBeLessThan(5_000);

    const result = (await response.json()) as ProductSearchResponse;

    expect(result.products).toEqual([]);
    expect(result.total).toBe(0);
  });

  test('treats a script-tag search term as text and does not reflect it', async ({ request }) => {
    const scriptQuery = '<script>alert(1)</script>';
    const result = await searchProducts(request, scriptQuery);

    expect(result.products).toEqual([]);
    expect(result.total).toBe(0);
    expect(JSON.stringify(result)).not.toContain('<script');
  });
});
