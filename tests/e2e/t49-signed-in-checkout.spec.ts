import type { Page } from '@playwright/test';
import type {
  InboxMessage,
  ShopInboxResponse,
  ShopOrder,
} from '../../src/api/schemas/order.schema';
import { createAddress, createCard } from '../../src/data/factories';
import { expect, test } from '../../src/fixtures/test';
import { CheckoutPage } from '../../src/ui/pages/checkout.page';
import { ShopPage } from '../../src/ui/pages/shop.page';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../src/utils/allure-labels';
import { ORDER_DELIVERY_PRICES_CENTS } from '../../src/utils/constants';
import { dollarsToCents } from '../../src/utils/money';

test.use({ storageState: { cookies: [], origins: [] } });

async function cartTotalCents(page: Page): Promise<number> {
  return dollarsToCents(await page.getByTestId('cart-total').innerText());
}

test('CHK-02/E2E-01: completes signed-in promo checkout and receives order email', async ({
  inboxApi,
  ordersApi,
  page,
  shopper,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'End-to-end purchase',
    severity: Severity.CRITICAL,
  });

  const headers = {
    Authorization: `Bearer ${shopper.token}`,
    'X-Shop-Cart': shopper.cartId,
  };
  let orderId: string | undefined;

  try {
    const shop = new ShopPage(page);
    await shop.open();
    await page.getByRole('searchbox', { name: 'Search products' }).fill('Aurora');
    await page.getByRole('button', { name: 'Search' }).click();

    const product = shop.product('Aurora 4K TV');
    await expect(product.root).toBeVisible();
    await product.root.getByRole('link', { name: 'Aurora 4K TV' }).click();
    await page.getByRole('radio', { name: '65 inch' }).check();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await shop.header.openCart();

    const originalCartTotal = await cartTotalCents(page);
    await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
    await page.getByRole('button', { name: /apply/i }).click();
    await expect(page.getByTestId('applied-promo')).toContainText('SAVE10');

    const expectedDiscount = Math.round((originalCartTotal * 10) / 100);
    const expectedDiscountedTotal = originalCartTotal - expectedDiscount;
    await expect.poll(() => cartTotalCents(page)).toBe(expectedDiscountedTotal);
    const discountedCartTotal = await cartTotalCents(page);

    await page.getByRole('link', { name: 'Proceed to checkout' }).click();
    await expect(page.getByLabel('Email')).toHaveValue(shopper.user.email);

    const fullName = `${shopper.user.firstName} ${shopper.user.lastName}`;
    const address = createAddress();
    await page.getByLabel('Full name').fill(fullName);
    await page.getByLabel('Street address').fill(address.street);
    await page.getByLabel('City').fill(address.city);
    await page.getByLabel('Postcode').fill(address.postalCode);
    await page.getByLabel('Country').selectOption({ label: address.country });
    await page.getByRole('radio', { name: 'Express delivery (next day)' }).check();

    const expectedTotal = discountedCartTotal + ORDER_DELIVERY_PRICES_CENTS.express;
    await expect(page.getByTestId('order-delivery')).toHaveText('$19.99');
    await expect
      .poll(async () => dollarsToCents(await page.getByTestId('order-total').innerText()))
      .toBe(expectedTotal);

    await page.getByRole('button', { name: 'Continue to payment' }).click();
    const orderResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/shop/orders' && response.request().method() === 'POST';
    });

    const checkout = new CheckoutPage(page);
    await checkout.payWith(createCard({ cardholderName: fullName }));

    const orderResponse = await orderResponsePromise;
    expect(orderResponse.status(), 'Creating the signed-in order failed').toBe(201);
    const order = (await orderResponse.json()) as ShopOrder;
    orderId = order.id;
    expect(order.email).toBe(shopper.user.email);
    expect(order.totalCents).toBe(expectedTotal);

    await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();

    await page.goto('/shop/orders');
    const orderItem = page
      .getByRole('list', { name: 'Orders' })
      .getByRole('listitem')
      .filter({ hasText: order.id });
    await expect(orderItem).toBeVisible();

    let confirmation: InboxMessage | undefined;
    await expect
      .poll(
        async () => {
          const response = await inboxApi.list(shopper.user.email);
          await expect(response, 'Reading the order confirmation inbox failed').toBeOK();
          const body = (await response.json()) as ShopInboxResponse;
          confirmation = body.messages.find(
            (message) => message.totalCents === order.totalCents && /order/i.test(message.subject),
          );
          return confirmation !== undefined;
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    expect(confirmation?.totalCents).toBe(order.totalCents);
    expect(confirmation?.subject).toMatch(/order/i);
  } finally {
    if (orderId) {
      const current = await ordersApi.get(orderId, headers);
      await expect(current, 'Reading the signed-in order during cleanup failed').toBeOK();
      const currentOrder = (await current.json()) as ShopOrder;
      if (currentOrder.status === 'Processing') {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the signed-in test order failed').toBeOK();
      }
    }
  }
});
