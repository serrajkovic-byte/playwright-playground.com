import { randomUUID } from 'node:crypto';
import { Severity } from 'allure-js-commons';
import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { addCompactTv, headersFor } from './shop-test-helpers';

test.describe('Shop inbox API', () => {
  test.beforeEach(async () => {
    await setAllureLabels({
      epic: 'Shop',
      feature: 'Inbox',
      severity: Severity.NORMAL,
    });
  });

  test('INB-01: receives a confirmation email for the order email', async ({
    apiShopper,
    inboxApi,
    ordersApi,
    request,
  }) => {
    const headers = headersFor(apiShopper);
    await addCompactTv(request, headers);

    let orderId: string | undefined;
    try {
      const created = await ordersApi.create(headers, createOrderPayload(apiShopper.user.email));
      expect(created.status()).toBe(201);

      const order = (await created.json()) as ShopOrder;
      orderId = order.id;

      await inboxApi.expectMessage(apiShopper.user.email, {
        id: order.id,
        subject: `Your order ${order.id} is confirmed`,
      });
    } finally {
      if (orderId) {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the INB-01 test order failed').toBeOK();
      }
    }
  });

  test('INB-02: matches the order ID, items, and total in the confirmation email', async ({
    apiShopper,
    inboxApi,
    ordersApi,
    request,
  }) => {
    const headers = headersFor(apiShopper);
    await addCompactTv(request, headers);

    let orderId: string | undefined;
    try {
      const addedMouse = await request.post('/api/shop/cart/items', {
        headers,
        data: { slug: 'wireless-mouse', quantity: 1, option: null },
      });
      await expect(addedMouse, 'Adding the Wireless Mouse failed').toBeOK();

      const created = await ordersApi.create(headers, createOrderPayload(apiShopper.user.email));
      expect(created.status()).toBe(201);

      const order = (await created.json()) as ShopOrder;
      orderId = order.id;

      await inboxApi.expectMessage(apiShopper.user.email, {
        id: order.id,
        subject: `Your order ${order.id} is confirmed`,
        items: expect.arrayContaining(['1 × Compact HD TV', '1 × Wireless Mouse']),
        totalCents: order.totalCents,
      });
    } finally {
      if (orderId) {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the INB-02 test order failed').toBeOK();
      }
    }
  });

  test('INB-03: sends a cancellation email when an order is cancelled', async ({
    apiShopper,
    inboxApi,
    ordersApi,
    request,
  }) => {
    test.skip(true, 'The Shop API currently sends confirmation emails only.');

    const headers = headersFor(apiShopper);
    await addCompactTv(request, headers);

    let orderId: string | undefined;
    try {
      const created = await ordersApi.create(headers, createOrderPayload(apiShopper.user.email));
      expect(created.status()).toBe(201);

      const order = (await created.json()) as ShopOrder;
      orderId = order.id;

      const cancelled = await ordersApi.cancel(order.id, headers);
      await expect(cancelled).toBeOK();
      orderId = undefined;

      await inboxApi.expectMessage(apiShopper.user.email, {
        id: order.id,
        subject: `Your order ${order.id} was cancelled`,
      });
    } finally {
      if (orderId) {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the INB-03 test order failed').toBeOK();
      }
    }
  });

  test('INB-04: handles missing and invalid email filters and returns an empty unused inbox', async ({
    inboxApi,
  }) => {
    const missingEmail = await inboxApi.list();
    expect(missingEmail.status()).toBe(400);
    expect(await missingEmail.json()).toMatchObject({
      error: 'email must be a valid email address',
    });

    const invalidEmail = await inboxApi.list('not-an-email');
    expect(invalidEmail.status()).toBe(400);
    expect(await invalidEmail.json()).toMatchObject({
      error: 'email must be a valid email address',
    });

    const unusedEmail = await inboxApi.list(`qa-${randomUUID()}@example.test`);
    await expect(unusedEmail).toBeOK();
    expect((await unusedEmail.json()).messages).toEqual([]);
  });
});
