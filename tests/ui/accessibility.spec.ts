import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { Severity } from 'allure-js-commons';
import { expect, test } from '../../src/fixtures/test';
import { CART_STORAGE_KEY, CartPage } from '../../src/ui/pages/cart.page';
import { ShopPage } from '../../src/ui/pages/shop.page';
import { setAllureLabels } from '../../src/utils/allure-labels';

test.use({ storageState: { cookies: [], origins: [] } });

async function scanPage(page: Page, testInfo: TestInfo): Promise<void> {
  const { violations, incomplete } = await new AxeBuilder({ page }).analyze();

  await testInfo.attach('axe accessibility results', {
    body: Buffer.from(JSON.stringify({ violations, incomplete }, null, 2)),
    contentType: 'application/json',
  });

  const seriousViolations = violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(seriousViolations, 'Serious or critical accessibility violations').toEqual([]);
}

async function openCart(page: Page, cartId: string): Promise<CartPage> {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: CART_STORAGE_KEY,
    value: cartId,
  });
  const cart = new CartPage(page);
  await cart.open();
  await expect(cart.item('Compact HD TV')).toBeVisible();
  return cart;
}

test.describe('NF-01: accessibility', () => {
  test.beforeEach(async () => {
    await setAllureLabels({
      epic: 'Non-functional',
      feature: 'Accessibility',
      severity: Severity.CRITICAL,
    });
  });

  test('catalog has no serious or critical violations', async ({ page }, testInfo) => {
    const shop = new ShopPage(page);
    await shop.open();
    await expect(shop.product('Compact HD TV').root).toBeVisible();
    await scanPage(page, testInfo);
  });

  test('product has no serious or critical violations', async ({ page }, testInfo) => {
    const shop = new ShopPage(page);
    await shop.open();
    await shop.product('Compact HD TV').root.getByRole('link', { name: 'Compact HD TV' }).click();
    await expect(page.getByRole('heading', { name: 'Compact HD TV', exact: true })).toBeVisible();
    await scanPage(page, testInfo);
  });

  test('cart has no serious or critical violations', async ({ page, cartWithItems }, testInfo) => {
    await openCart(page, cartWithItems.cartId);
    await scanPage(page, testInfo);
  });

  test('checkout has no serious or critical violations', async ({
    page,
    cartWithItems,
  }, testInfo) => {
    await openCart(page, cartWithItems.cartId);
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await expect(page.getByLabel('Street address')).toBeVisible();
    await scanPage(page, testInfo);
  });
});
