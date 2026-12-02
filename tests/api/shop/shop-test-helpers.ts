import type { APIRequestContext } from '@playwright/test';
import type { ShopApiHeaders } from '../../../src/api/clients/orders-api.client';
import { expect } from '../../../src/fixtures/test';

type ShopperCredentials = {
  token: string;
  cartId: string;
};

export function headersFor(shopper: ShopperCredentials): ShopApiHeaders {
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
