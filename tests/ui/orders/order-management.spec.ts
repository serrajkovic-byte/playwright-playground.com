import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { addCompactTv, headersFor } from '../../api/shop/shop-test-helpers';

test.beforeEach(async () => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Order Management',
    severity: Severity.NORMAL,
  });
});

test('ORD-12 UI: Cancels a Processing order and displays Cancelled status', async ({
  ordersApi,
  page,
  request,
  shopper,
}) => {
  const headers = headersFor(shopper);
  let orderId: string | undefined;

  try {
    await addCompactTv(request, headers);
    const created = await ordersApi.create(
      headers,
      createOrderPayload(shopper.user.email, {
        delivery: 'standard',
        fullName: `${shopper.user.firstName} ${shopper.user.lastName}`,
      }),
    );
    expect(created.status()).toBe(201);

    const order = (await created.json()) as ShopOrder;
    orderId = order.id;
    expect(order.status).toBe('Processing');

    await page.goto('/shop/orders');
    const orderItem = page
      .getByRole('list', { name: 'Orders' })
      .getByRole('listitem')
      .filter({ hasText: order.id });
    await expect(orderItem).toBeVisible();
    await expect(orderItem.getByText('Processing', { exact: true })).toBeVisible();

    await orderItem.getByRole('button', { name: /cancel/i }).click();

    await expect(orderItem.getByText('Cancelled', { exact: true })).toBeVisible();
    await page.reload();
    await expect(orderItem.getByText('Cancelled', { exact: true })).toBeVisible();
  } finally {
    if (orderId) {
      const current = await ordersApi.get(orderId, headers);
      await expect(current, 'Reading the ORD-12 UI test order during cleanup failed').toBeOK();
      const currentOrder = (await current.json()) as ShopOrder;
      if (currentOrder.status === 'Processing') {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the ORD-12 UI test order failed').toBeOK();
      }
    }
  }
});
