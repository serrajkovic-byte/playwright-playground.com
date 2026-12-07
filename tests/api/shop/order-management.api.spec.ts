import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload, createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { addCompactTv, expectTerminalOrderStatus, headersFor } from './shop-test-helpers';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.beforeEach(async () => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Order Management',
    severity: Severity.NORMAL,
  });
});

test("ORD-09: requires authentication and isolates each user's order list", async ({
  apiShopper,
  authApi,
  cartWithItems,
  ordersApi,
  request,
}) => {
  const userAHeaders = headersFor(apiShopper);
  const userAAuthHeaders = { Authorization: userAHeaders.Authorization };
  const userB = createUser();
  const registration = await authApi.register(userB);
  await expect(registration, 'Registering User B failed').toBeOK();
  const body = (await registration.json()) as { token: string };
  const userBHeaders = {
    Authorization: `Bearer ${body.token}`,
    'X-Shop-Cart': cartWithItems.cartId,
  };
  const userBAuthHeaders = { Authorization: userBHeaders.Authorization };

  let userAOrderId: string | undefined;
  let userBOrderId: string | undefined;
  try {
    await addCompactTv(request, userAHeaders);

    const userAOrderResponse = await ordersApi.create(
      userAHeaders,
      createOrderPayload(apiShopper.user.email, { delivery: 'standard' }),
    );
    expect(userAOrderResponse.status()).toBe(201);
    const userAOrder = (await userAOrderResponse.json()) as ShopOrder;
    userAOrderId = userAOrder.id;

    const userBOrderResponse = await ordersApi.create(
      userBHeaders,
      createOrderPayload(userB.email, { delivery: 'standard' }),
    );
    expect(userBOrderResponse.status()).toBe(201);
    const userBOrder = (await userBOrderResponse.json()) as ShopOrder;
    userBOrderId = userBOrder.id;

    const userAOrdersResponse = await ordersApi.list(userAAuthHeaders);
    await expect(userAOrdersResponse).toBeOK();
    const userAOrders = (await userAOrdersResponse.json()) as { orders: ShopOrder[] };
    expect(userAOrders.orders).toContainEqual(
      expect.objectContaining({ id: userAOrder.id, email: apiShopper.user.email }),
    );
    expect(userAOrders.orders).not.toContainEqual(
      expect.objectContaining({ id: userBOrder.id, email: userB.email }),
    );

    const userBOrdersResponse = await ordersApi.list(userBAuthHeaders);
    await expect(userBOrdersResponse).toBeOK();
    const userBOrders = (await userBOrdersResponse.json()) as { orders: ShopOrder[] };
    expect(userBOrders.orders).toContainEqual(
      expect.objectContaining({ id: userBOrder.id, email: userB.email }),
    );
    expect(userBOrders.orders).not.toContainEqual(
      expect.objectContaining({ id: userAOrder.id, email: apiShopper.user.email }),
    );

    const unauthenticated = await ordersApi.list();
    expect(unauthenticated.status()).toBe(401);
  } finally {
    const cleanupResponses = await Promise.all([
      ...(userAOrderId ? [ordersApi.cancel(userAOrderId, userAHeaders)] : []),
      ...(userBOrderId ? [ordersApi.cancel(userBOrderId, userBHeaders)] : []),
    ]);
    for (const cleanup of cleanupResponses) {
      await expect(cleanup, 'Cancelling an ORD-09 test order failed').toBeOK();
    }
  }
});

test('ORD-10: returns the requested order and 404 for an unknown order ID', async ({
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

    const fetched = await ordersApi.get(order.id, headers);
    await expect(fetched).toBeOK();
    expect(await fetched.json()).toMatchObject({
      ...order,
      id: order.id,
      status: 'Processing',
    });

    const missing = await ordersApi.get('no-such-qa-order', headers);
    expect(missing.status()).toBe(404);
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the ORD-10 test order failed').toBeOK();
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

test('ORD-13: rejects a second cancellation after the order is Cancelled', async ({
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

    const firstCancellation = await ordersApi.cancel(order.id, headers);
    await expect(firstCancellation).toBeOK();
    orderId = undefined;
    expect(await firstCancellation.json()).toMatchObject({
      id: order.id,
      cancelled: true,
      status: 'Cancelled',
    });

    const persistedAfterFirstCancellation = await ordersApi.get(order.id, headers);
    await expect(persistedAfterFirstCancellation).toBeOK();
    expect(await persistedAfterFirstCancellation.json()).toMatchObject({
      ...order,
      id: order.id,
      status: 'Cancelled',
    });

    const repeatedCancellation = await ordersApi.cancel(order.id, headers);
    expect(repeatedCancellation.status()).toBe(409);
    expect(await repeatedCancellation.json()).toMatchObject({ code: 'NOT_CANCELLABLE' });

    const persistedAfterRepeatedCancellation = await ordersApi.get(order.id, headers);
    await expect(persistedAfterRepeatedCancellation).toBeOK();
    expect(await persistedAfterRepeatedCancellation.json()).toMatchObject({
      ...order,
      id: order.id,
      status: 'Cancelled',
    });
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the ORD-13 test order failed').toBeOK();
    }
  }
});

test("ORD-14: prevents User B from cancelling User A's order", async ({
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
    const userBHeaders = { Authorization: `Bearer ${body.token}` };

    const userBCancellation = await ordersApi.cancel(order.id, userBHeaders);
    expect(userBCancellation.status()).toBe(404);

    const userAOrder = await ordersApi.get(order.id, headers);
    await expect(userAOrder).toBeOK();
    expect(await userAOrder.json()).toMatchObject({
      ...order,
      id: order.id,
      status: 'Processing',
    });
  } finally {
    if (orderId) {
      const current = await ordersApi.get(orderId, headers);
      await expect(current, 'Reading the ORD-14 test order before cleanup failed').toBeOK();
      const currentOrder = (await current.json()) as ShopOrder;
      if (currentOrder.status === 'Processing') {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the ORD-14 test order failed').toBeOK();
      } else {
        expectTerminalOrderStatus(currentOrder.status, 'ORD-14 cleanup');
      }
    }
  }
});
