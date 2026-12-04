import type { OrderPayload, ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload } from '../../../src/data/factories';
import { ORDER_DELIVERY_PRICES_CENTS, PROMO_CODES, TEST_CARDS } from '../../../src/utils/constants';
import { expect, test } from '../../../src/fixtures/test';
import {
  addCompactTv,
  expectNoOrderForEmail,
  expectRejectedOrder,
  headersFor,
  type ExpectedFailure,
} from './shop-test-helpers';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.beforeEach(async () => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Order Creation',
    severity: Severity.NORMAL,
  });
});

type ValidationCase = {
  name: string;
  error: string;
  code?: string;
  requestBody: (payload: OrderPayload) => object;
};

const validationCases: ValidationCase[] = [
  {
    name: 'invalid email',
    requestBody: (payload) => ({ ...payload, email: 'not-an-email' }),
    error: 'email must be a valid email address',
  },
  {
    name: 'missing email',
    requestBody: (payload) => ({ ...payload, email: undefined }),
    error: 'email must be a valid email address',
  },
  {
    name: 'missing full name',
    requestBody: (payload) => ({
      ...payload,
      address: { ...payload.address, fullName: undefined },
    }),
    error: 'address.fullName is required',
  },
  {
    name: 'missing street',
    requestBody: (payload) => ({ ...payload, address: { ...payload.address, street: undefined } }),
    error: 'address.street is required',
  },
  {
    name: 'missing city',
    requestBody: (payload) => ({ ...payload, address: { ...payload.address, city: undefined } }),
    error: 'address.city is required',
  },
  {
    name: 'missing postcode',
    requestBody: (payload) => ({
      ...payload,
      address: { ...payload.address, postcode: undefined },
    }),
    error: 'address.postcode is required',
  },
  {
    name: 'missing country',
    requestBody: (payload) => ({
      ...payload,
      address: { ...payload.address, country: undefined },
    }),
    error: 'address.country is required',
  },
  {
    name: 'missing delivery',
    requestBody: (payload) => ({ ...payload, delivery: undefined }),
    error: 'delivery must be standard, express or pickup',
  },
  {
    name: 'missing card',
    requestBody: (payload) => ({ ...payload, card: undefined }),
    error: 'The card number is not valid.',
    code: 'INVALID_CARD',
  },
  {
    name: 'invalid card number',
    requestBody: (payload) => ({
      ...payload,
      card: { ...payload.card, number: TEST_CARDS.invalid },
    }),
    error: 'The card number is not valid.',
    code: 'INVALID_CARD',
  },
  {
    name: 'invalid expiry date',
    requestBody: (payload) => ({ ...payload, card: { ...payload.card, expiry: 'x' } }),
    error: 'The expiry date is not valid.',
    code: 'INVALID_EXPIRY',
  },
  {
    name: 'invalid CVC',
    requestBody: (payload) => ({ ...payload, card: { ...payload.card, cvc: 'x' } }),
    error: 'The CVC must be 3 digits.',
    code: 'INVALID_CVC',
  },
];

const declinedCardFailure: ExpectedFailure = {
  status: 402,
  code: 'CARD_DECLINED',
  error: 'Your card was declined.',
};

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

test('ORD-02: includes express delivery in the order total', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const cartResponse = await request.get('/api/shop/cart?delivery=express', { headers });
    await expect(cartResponse).toBeOK();
    const cart = (await cartResponse.json()) as { totalCents: number; deliveryCents: number };
    expect(cart.deliveryCents).toBe(ORDER_DELIVERY_PRICES_CENTS.express);

    const response = await ordersApi.create(
      headers,
      createOrderPayload(apiShopper.user.email, { delivery: 'express' }),
    );
    expect(response.status()).toBe(201);

    const order = (await response.json()) as ShopOrder;
    orderId = order.id;
    expect(order.totalCents).toBe(cart.totalCents);
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the express-delivery order failed').toBeOK();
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

test('ORD-04: rejects a declined card without creating an order', async ({
  apiShopper,
  inboxApi,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  await expectRejectedOrder(
    request,
    ordersApi,
    headers,
    createOrderPayload(apiShopper.user.email, { cardNumber: TEST_CARDS.declined }),
    declinedCardFailure,
  );
  await expectNoOrderForEmail(
    apiShopper,
    apiShopper.user.email,
    true,
    ordersApi,
    inboxApi,
    request,
  );
});

test('ORD-05: requires and validates 3-D Secure authentication', async ({
  apiShopper,
  inboxApi,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);
  const email = apiShopper.user.email;

  await expectRejectedOrder(
    request,
    ordersApi,
    headers,
    createOrderPayload(email, { cardNumber: TEST_CARDS.threeDS }),
    {
      status: 402,
      code: 'REQUIRES_3DS',
      error: 'Your bank needs to confirm this payment.',
    },
  );
  await expectRejectedOrder(
    request,
    ordersApi,
    headers,
    createOrderPayload(email, { cardNumber: TEST_CARDS.threeDS, threeDS: 'rejected' }),
    {
      status: 402,
      code: 'AUTHENTICATION_FAILED',
      error: 'Your bank rejected the payment.',
    },
  );
  await expectNoOrderForEmail(apiShopper, email, true, ordersApi, inboxApi, request);
});

test('ORD-05: approves a 3-D Secure payment and cancels the order', async ({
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
        cardNumber: TEST_CARDS.threeDS,
        threeDS: 'approved',
      }),
    );
    expect(response.status()).toBe(201);

    const order = (await response.json()) as ShopOrder;
    orderId = order.id;
    expect(order).toMatchObject({
      id: expect.stringMatching(/^QE-/),
      status: 'Processing',
      cardLast4: '3220',
    });

    const cancelled = await ordersApi.cancel(order.id, headers);
    await expect(cancelled).toBeOK();
    orderId = undefined;
    expect((await cancelled.json()).status).toBe('Cancelled');
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the 3-D Secure order failed').toBeOK();
    }
  }
});

for (const validation of validationCases) {
  test(`ORD-06: validates ${validation.name}`, async ({
    apiShopper,
    inboxApi,
    ordersApi,
    request,
  }) => {
    const headers = headersFor(apiShopper);
    await addCompactTv(request, headers);
    const payload = createOrderPayload(apiShopper.user.email);

    await expectRejectedOrder(request, ordersApi, headers, validation.requestBody(payload), {
      status: 400,
      error: validation.error,
      ...(validation.code ? { code: validation.code } : {}),
    });
    await expectNoOrderForEmail(
      apiShopper,
      payload.email,
      payload.email !== 'not-an-email',
      ordersApi,
      inboxApi,
      request,
    );
  });
}

test('ORD-07: rejects order creation with an empty cart', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await expectRejectedOrder(
    request,
    ordersApi,
    headers,
    createOrderPayload(apiShopper.user.email),
    {
      status: 400,
      code: 'EMPTY_CART',
      error: 'Your cart is empty.',
    },
  );

  const cart = await request.get('/api/shop/cart', { headers });
  await expect(cart).toBeOK();
  expect((await cart.json()).items).toHaveLength(0);
});

test('ORD-08: clears the cart after a successful order', async ({
  apiShopper,
  ordersApi,
  request,
}) => {
  const headers = headersFor(apiShopper);
  await addCompactTv(request, headers);

  let orderId: string | undefined;
  try {
    const response = await ordersApi.create(headers, createOrderPayload(apiShopper.user.email));
    expect(response.status()).toBe(201);

    const order = (await response.json()) as ShopOrder;
    orderId = order.id;

    const cartAfterOrder = await request.get('/api/shop/cart', { headers });
    await expect(cartAfterOrder).toBeOK();
    expect(await cartAfterOrder.json()).toMatchObject({ items: [], totalCents: 0 });
  } finally {
    if (orderId) {
      const cleanup = await ordersApi.cancel(orderId, headers);
      await expect(cleanup, 'Cancelling the cart-clear test order failed').toBeOK();
    }
  }
});
