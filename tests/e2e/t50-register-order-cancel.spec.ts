import type { ShopApiHeaders } from '../../src/api/clients/orders-api.client';
import type { ShopOrder } from '../../src/api/schemas/order.schema';
import { createAddress, createCard, createUser } from '../../src/data/factories';
import { expect, test } from '../../src/fixtures/test';
import { RegistrationPage } from '../../src/ui/pages/registration.page';
import { CheckoutPage } from '../../src/ui/pages/checkout.page';
import { ShopPage } from '../../src/ui/pages/shop.page';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../src/utils/allure-labels';

test.use({ storageState: { cookies: [], origins: [] } });

test('E2E-02: registers, places an order, and cancels it from My Orders', async ({
  ordersApi,
  page,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'End-to-end order cancellation',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  let orderId: string | undefined;
  let cleanupHeaders: ShopApiHeaders | undefined;

  try {
    const registration = new RegistrationPage(page);
    await registration.open();
    await registration.register(`${user.firstName} ${user.lastName}`, user.email, user.password);
    await expect(page).toHaveURL(/\/shop\/?$/);
    await expect(registration.welcomeMessage(user.firstName)).toBeVisible();

    const shop = new ShopPage(page);
    await shop.open();
    await page.getByRole('searchbox', { name: 'Search products' }).fill('Compact HD TV');
    await page.getByRole('button', { name: 'Search' }).click();
    const product = shop.product('Compact HD TV');
    await expect(product.root).toBeVisible();
    await product.addToCart();
    await shop.header.openCart();
    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await expect(page.getByLabel('Email')).toHaveValue(user.email);

    const fullName = `${user.firstName} ${user.lastName}`;
    const address = createAddress();
    await page.getByLabel('Full name').fill(fullName);
    await page.getByLabel('Street address').fill(address.street);
    await page.getByLabel('City').fill(address.city);
    await page.getByLabel('Postcode').fill(address.postalCode);
    await page.getByLabel('Country').selectOption({ label: address.country });

    const session = await page.evaluate(() => ({
      token: localStorage.getItem('qa-shop-token'),
      cartId: localStorage.getItem('qa-shop-cart'),
    }));
    if (!session.token || !session.cartId) {
      throw new Error('The registered session is missing its token or cart ID.');
    }
    cleanupHeaders = {
      Authorization: `Bearer ${session.token}`,
      'X-Shop-Cart': session.cartId,
    };

    await page.getByRole('button', { name: 'Continue to payment' }).click();
    const orderResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/shop/orders' && response.request().method() === 'POST';
    });

    const checkout = new CheckoutPage(page);
    await checkout.payWith(createCard({ cardholderName: fullName }));

    const orderResponse = await orderResponsePromise;
    const order = (await orderResponse.json()) as ShopOrder;
    if (typeof order.id === 'string' && order.id.length > 0) {
      orderId = order.id;
    }
    expect(orderResponse.status(), 'Creating the registered user order failed').toBe(201);
    expect(orderId, 'The registered user order response did not include an order ID').toBeDefined();
    expect(order.email).toBe(user.email);
    expect(order.status).toBe('Processing');

    await page.goto('/shop/orders');
    const orderItem = page
      .getByRole('list', { name: 'Orders' })
      .getByRole('listitem')
      .filter({ hasText: order.id });
    await expect(orderItem).toBeVisible();
    await expect(orderItem.getByText('Processing', { exact: true })).toBeVisible();

    const cancellationResponsePromise = page.waitForResponse(
      (response) => {
        const url = new URL(response.url());
        return (
          url.pathname === `/api/shop/orders/${encodeURIComponent(order.id)}/cancel` &&
          response.request().method() === 'POST'
        );
      },
      { timeout: 15_000 },
    );
    await orderItem.getByRole('button', { name: /cancel/i }).click();
    const cancellationResponse = await cancellationResponsePromise;
    expect(cancellationResponse.ok(), 'Cancelling the order failed').toBe(true);
    expect(await cancellationResponse.json()).toMatchObject({
      id: order.id,
      cancelled: true,
      status: 'Cancelled',
    });
    await expect(orderItem.getByText('Cancelled', { exact: true })).toBeVisible();

    await page.reload();
    const reloadedOrder = page
      .getByRole('list', { name: 'Orders' })
      .getByRole('listitem')
      .filter({ hasText: order.id });
    await expect(reloadedOrder.getByText('Cancelled', { exact: true })).toBeVisible();
  } finally {
    if (orderId && cleanupHeaders) {
      const current = await ordersApi.get(orderId, cleanupHeaders);
      await expect(current, 'Reading the E2E-02 order during cleanup failed').toBeOK();
      const currentOrder = (await current.json()) as ShopOrder;
      if (currentOrder.status === 'Processing') {
        const cleanup = await ordersApi.cancel(orderId, cleanupHeaders);
        await expect(cleanup, 'Cancelling the E2E-02 test order failed').toBeOK();
        expect(await cleanup.json()).toMatchObject({
          id: orderId,
          cancelled: true,
          status: 'Cancelled',
        });
      }
    }
  }
});
