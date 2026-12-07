import { performance } from 'node:perf_hooks';
import type { Page } from '@playwright/test';

import { expect, test } from '../../../src/fixtures/test-fixtures';
import { ShopPage } from '../../../src/ui/pages/shop.page';

const MAX_SEARCH_RESPONSE_TIME_MS = 5_000;

async function searchAndExpectNoMatches(page: Page, query: string): Promise<number> {
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/shop/products' && url.searchParams.get('q') === query;
  });

  await page.getByRole('searchbox', { name: 'Search products' }).fill(query);
  const startedAt = performance.now();
  await page.getByRole('button', { name: 'Search' }).click();
  const response = await responsePromise;
  const responseTimeMs = performance.now() - startedAt;

  expect(response.ok(), 'Searching products failed').toBe(true);
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(query);
  await expect(page.getByText('0 products')).toBeVisible();
  await expect(page.getByText('No products match your search.')).toBeVisible();

  return responseTimeMs;
}

test.describe('robust product search UI', () => {
  test('handles special characters as part of the search term', async ({ page }) => {
    await new ShopPage(page).open();

    await searchAndExpectNoMatches(page, `no-match & + % ? # / " ' é`);
  });

  test('handles a very long search term within 5 seconds', async ({ page }) => {
    await new ShopPage(page).open();

    const responseTimeMs = await searchAndExpectNoMatches(page, 'x'.repeat(2048));

    expect(responseTimeMs, 'Long-query response exceeded 5 seconds').toBeLessThan(
      MAX_SEARCH_RESPONSE_TIME_MS,
    );
  });

  test('renders a script-tag search term without executing it', async ({ page }) => {
    await new ShopPage(page).open();
    await page.evaluate(() => {
      window.name = 'search-script-not-executed';
    });

    const scriptQuery = "<script>window.name='search-script-executed'</script>";
    await searchAndExpectNoMatches(page, scriptQuery);

    expect(await page.evaluate(() => window.name)).toBe('search-script-not-executed');
    await expect(page.locator('script').filter({ hasText: 'search-script-executed' })).toHaveCount(
      0,
    );
  });
});
