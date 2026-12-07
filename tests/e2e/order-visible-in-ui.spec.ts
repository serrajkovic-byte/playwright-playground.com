import { Severity } from 'allure-js-commons';
import { expect, test } from '../../src/fixtures/test';
import { createOrderPayload } from '../../src/data/factories';
import type { ShopOrder } from '../../src/api/schemas/order.schema';
import { setAllureLabels } from '../../src/utils/allure-labels';
import { addCompactTv, expectTerminalOrderStatus, headersFor } from '../api/shop/shop-test-helpers';

test('E2E-03: shows the API-created order correctly in the UI', async ({
  page,
  request,
  shopper,
  ordersApi,
}) => {
  await setAllureLabels({ epic: 'Shop', feature: 'Journey', severity: Severity.NORMAL });

  const headers = headersFor(shopper);
  let orderId: string | undefined;

  try {
    await addCompactTv(request, headers);

    const created = await ordersApi.create(
      headers,
      createOrderPayload(shopper.user.email, {
        fullName: `${shopper.user.firstName} ${shopper.user.lastName}`,
      }),
    );
    expect(created.status()).toBe(201);
    const order = (await created.json()) as ShopOrder;
    orderId = order.id;
    expect(order.status).toBe('Processing');

    await page.goto('/shop/orders');
    await expect(page.getByRole('heading', { name: /orders/i })).toBeVisible();
    const orderItem = page
      .getByRole('list', { name: 'Orders' })
      .getByRole('listitem')
      .filter({ has: page.getByText(order.id, { exact: true }) });
    await expect(orderItem).toBeVisible();
    await expect(orderItem.getByText('Compact HD TV')).toBeVisible();
    await expect(
      orderItem.getByText(
        new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
          order.totalCents / 100,
        ),
      ),
    ).toBeVisible();
    await expect(orderItem.getByText('Processing', { exact: true })).toBeVisible();
  } finally {
    try {
      if (orderId) {
        const current = await ordersApi.get(orderId, headers);
        await expect(current, 'Reading the API-created UI order before cleanup failed').toBeOK();
        const currentOrder = (await current.json()) as ShopOrder;
        if (currentOrder.status === 'Processing') {
          const cleanup = await ordersApi.cancel(orderId, headers);
          await expect(cleanup, 'Cancelling the API-created UI order failed').toBeOK();
        } else {
          expectTerminalOrderStatus(currentOrder.status, 'E2E-03 cleanup');
        }
      }
    } finally {
      if (!page.isClosed()) {
        await page.close();
      }
    }
  }
});
