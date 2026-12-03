import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload, createUser } from '../../../src/data/factories';
import { PROMO_CODES } from '../../../src/utils/constants';
import { expect, test } from '../../../src/fixtures/test';
import { addCompactTv, headersFor } from './shop-test-helpers';

test('ORD-01: creates a standard-delivery order with a valid card', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const response = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, {
        delivery: 'standard',
        fullName: `${apiShopper.user.firstName} ${apiShopper.user.lastName}`,
      }),
    );
    expect(response.status()).toBe(201);

    const order = (await response.json()) as ShopOrder;
    orderId = order.id;
    expect(order).toMatchObject({
      id: expect.stringMatching(/^QE-/),
      email: apiShopper.user.email,
      status: 'Processing',
      cardLast4: '4242',
    });
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the standard-order test order failed').toBeOK();
    }
  }
});

test('ORD-03: calculates the order total from subtotal, promo, and delivery', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);
  await addCompactTv(request, headers);

  const promo = await request.post('/api/shop/cart/promo', {
    headers,
    data: { code: PROMO_CODES.welcome20 },
  });
  await expect(promo, 'Applying the test promo code failed').toBeOK();
  expect(await promo.json()).toMatchObject({
    promo: PROMO_CODES.welcome20,
    discountCents: 2000,
  });

  let orderId: string | undefined;
  try {
    const cartResponse = await request.get('/api/shop/cart?delivery=standard', { headers });
    await expect(cartResponse).toBeOK();
    const cart = (await cartResponse.json()) as {
      subtotalCents: number;
      discountCents: number;
      deliveryCents: number;
      totalCents: number;
    };
    const expectedTotal = cart.subtotalCents - cart.discountCents + cart.deliveryCents;
    expect(cart.totalCents).toBe(expectedTotal);

    const response = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, { delivery: 'standard' }),
    );
    expect(response.status()).toBe(201);

    const order = (await response.json()) as ShopOrder;
    orderId = order.id;
    expect(order.totalCents).toBe(expectedTotal);
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the promo-total test order failed').toBeOK();
    }
  }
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
