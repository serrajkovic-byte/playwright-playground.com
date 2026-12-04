import type { Response } from '@playwright/test';
import { Severity } from 'allure-js-commons';
import type { OrdersApiClient } from '../../../src/api/clients/orders-api.client';
import { createAddress, createCard, createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { CartPage } from '../../../src/ui/pages/cart.page';
import { CheckoutPage } from '../../../src/ui/pages/checkout.page';
import { ShopPage } from '../../../src/ui/pages/shop.page';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.use({ storageState: { cookies: [], origins: [] } });

async function cancelGuestOrder(
  response: Response,
  ordersApi: OrdersApiClient,
  cartId: string,
): Promise<void> {
  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null || !('id' in body) || typeof body.id !== 'string') {
    throw new Error('Guest checkout did not return a valid order ID.');
  }
  const cleanup = await ordersApi.cancel(body.id, { 'X-Shop-Cart': cartId });
  await expect(cleanup, 'Cancelling the guest order failed').toBeOK();
}

test(
  'guest can complete checkout from the catalog',
  { tag: '@smoke' },
  async ({ page, context, cartApi, ordersApi }) => {
    await setAllureLabels({ epic: 'Shop', feature: 'Checkout', severity: Severity.CRITICAL });
    await context.addInitScript(
      (cartId) => localStorage.setItem('qa-shop-cart', cartId),
      cartApi.cartId,
    );

    const shop = new ShopPage(page);
    const cart = new CartPage(page);
    const checkout = new CheckoutPage(page);
    const product = shop.product('Compact HD TV');
    await shop.open();
    await expect(product.root).toBeVisible();
    await product.addToCart();
    await shop.header.openCart();
    await expect(cart.item('Compact HD TV')).toBeVisible();
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await page.getByRole('button', { name: 'Continue as guest' }).click();

    const user = createUser();
    const address = createAddress();
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Full name').fill(`${user.firstName} ${user.lastName}`);
    await page.getByLabel('Street address').fill(address.street);
    await page.getByLabel('City').fill(address.city);
    await page.getByLabel('Postcode').fill(address.postalCode);
    await page.getByLabel('Country').selectOption({ label: 'United States' });
    await page.getByRole('button', { name: 'Continue to payment' }).click();

    let orderResponse: Response | undefined;
    page.on('response', (response) => {
      if (
        new URL(response.url()).pathname === '/api/shop/orders' &&
        response.request().method() === 'POST'
      ) {
        orderResponse = response;
      }
    });

    try {
      await checkout.payWith(createCard());
      expect(orderResponse?.status(), 'Creating the guest order failed').toBe(201);
      await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
    } finally {
      if (orderResponse?.ok()) {
        await cancelGuestOrder(orderResponse, ordersApi, cartApi.cartId);
      }
    }
  },
);
