import type { APIRequestContext } from '@playwright/test';
import type { InboxApiClient } from '../../../src/api/clients/inbox-api.client';
import type { OrdersApiClient, ShopApiHeaders } from '../../../src/api/clients/orders-api.client';
import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { expect } from '../../../src/fixtures/test';

export type Shopper = {
  user: { firstName: string; lastName: string; email: string };
  token: string;
  cartId: string;
};

export type ExpectedFailure = {
  status: number;
  code?: string;
  error?: string;
};

export function expectTerminalOrderStatus(status: ShopOrder['status'], context: string): void {
  const terminalStatuses = ['Cancelled', 'Shipped'];
  expect(
    terminalStatuses,
    `${context}: expected a terminal order status (${terminalStatuses.join(
      ' or ',
    )}), received "${status}"`,
  ).toContain(status);
}

export function headersFor(shopper: Pick<Shopper, 'token' | 'cartId'>): ShopApiHeaders {
  return {
    Authorization: `Bearer ${shopper.token}`,
    'X-Shop-Cart': shopper.cartId,
  };
}

export async function addCompactTv(
  request: APIRequestContext,
  headers: ShopApiHeaders,
): Promise<void> {
  const response = await request.post('/api/shop/cart/items', {
    headers,
    data: { slug: 'compact-hd-tv', quantity: 1, option: null },
  });
  expect(response.status(), 'Adding the test TV to the cart failed').toBe(201);
}

export async function expectRejectedOrder(
  request: APIRequestContext,
  ordersApi: OrdersApiClient,
  headers: ShopApiHeaders,
  payload: object,
  expected: ExpectedFailure,
): Promise<void> {
  let unexpectedOrderId: string | undefined;

  try {
    const response = await request.post('/api/shop/orders', { headers, data: payload });
    const body = (await response.json()) as {
      id?: unknown;
      code?: string;
      error?: string;
    };
    if (response.status() === 201 && typeof body.id === 'string') {
      unexpectedOrderId = body.id;
    }

    expect(response.status()).toBe(expected.status);
    expect(body).toMatchObject({
      ...(expected.code ? { code: expected.code } : {}),
      ...(expected.error ? { error: expected.error } : {}),
    });
  } finally {
    if (unexpectedOrderId) {
      const cleanup = await ordersApi.cancel(unexpectedOrderId, headers);
      await expect(cleanup, 'Cleaning up an unexpectedly created order failed').toBeOK();
    }
  }
}

export async function expectNoOrderForEmail(
  shopper: Shopper,
  email: string,
  checkInbox: boolean,
  ordersApi: OrdersApiClient,
  inboxApi: InboxApiClient,
  request: APIRequestContext,
): Promise<void> {
  const headers = headersFor(shopper);
  const orders = await ordersApi.list({ Authorization: headers.Authorization });
  await expect(orders, 'Reading the account orders failed').toBeOK();
  const orderList = (await orders.json()) as { orders: ShopOrder[] };
  expect(orderList.orders).not.toContainEqual(expect.objectContaining({ email }));

  if (checkInbox) {
    const inbox = await inboxApi.list(email);
    await expect(inbox, 'Reading the test inbox failed').toBeOK();
    expect((await inbox.json()).messages).toEqual([]);
  }

  const cart = await request.get('/api/shop/cart', { headers });
  await expect(cart, 'Reading the cart after a rejected order failed').toBeOK();
  expect((await cart.json()).items).toHaveLength(1);
}
