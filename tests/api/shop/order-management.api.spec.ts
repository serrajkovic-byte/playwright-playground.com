import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload, createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { addCompactTv, headersFor } from './shop-test-helpers';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.beforeEach(async () => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Order Management',
    severity: Severity.NORMAL,
  });
});

test("ORD-09: requires a token and lists only the authenticated user's orders", async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const unauthenticated = await ordersApi.list();
    expect(unauthenticated.status()).toBe(401);

    const created = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, { delivery: 'standard' }),
    );
    expect(created.status()).toBe(201);

    const order = (await created.json()) as ShopOrder;
    orderId = order.id;

    const listed = await ordersApi.list({ Authorization: headers.Authorization });
    await expect(listed).toBeOK();
    const response = (await listed.json()) as { orders: ShopOrder[] };
    expect(response.orders).toEqual([
      expect.objectContaining({ id: order.id, email: apiShopper.user.email }),
    ]);
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the ORD-09 test order failed').toBeOK();
    }
  }
});

test("ORD-11: prevents User B from reading User A's order", async ({
  apiShopper,
  authApi,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const created = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, { delivery: 'standard' }),
    );
    expect(created.status()).toBe(201);

    const order = (await created.json()) as ShopOrder;
    orderId = order.id;

    const userB = createUser();
    const registration = await authApi.register(userB);
    await expect(registration, 'Registering User B failed').toBeOK();
    const body = (await registration.json()) as { token: string };

    const userARead = await ordersApi.get(order.id, headers);
    await expect(userARead).toBeOK();

    const userBRead = await ordersApi.get(order.id, {
      Authorization: `Bearer ${body.token}`,
    });
    expect(userBRead.status()).toBe(404);
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the ORD-11 test order failed').toBeOK();
    }
  }
});

test('ORD-12: cancels an order while Processing and returns Cancelled status', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const created = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, { delivery: 'standard' }),
    );
    expect(created.status()).toBe(201);

    const order = (await created.json()) as ShopOrder;
    orderId = order.id;
    expect(order.status).toBe('Processing');

    const cancelled = await ordersApi.cancel(order.id, headers);
    await expect(cancelled).toBeOK();
    orderId = undefined;
    expect(await cancelled.json()).toMatchObject({
      id: order.id,
      cancelled: true,
      status: 'Cancelled',
    });

    const fetched = await ordersApi.get(order.id, headers);
    await expect(fetched).toBeOK();
    expect((await fetched.json()).status).toBe('Cancelled');
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the ORD-12 test order failed').toBeOK();
    }
  }
});
