import { randomUUID } from 'node:crypto';

import type { APIRequestContext, APIResponse } from '@playwright/test';

import { BaseApiClient } from './base-api.client';

/** The shop identifies a cart by this request header. */
export const CART_HEADER = 'X-Shop-Cart';

export type DeliveryMethod = 'standard' | 'express';

/**
 * Client for the cart endpoints. One instance is one cart: the cart id is a
 * UUID that the client chooses and sends in the X-Shop-Cart header, so a new
 * instance per test gives every test its own isolated cart.
 *
 * T24 creates the client and getCart().
 * T25 adds: addItem()    -> POST   /api/shop/cart/items
 * T26 adds: updateItem() -> PATCH  /api/shop/cart/items/:id
 *           removeItem() -> DELETE /api/shop/cart/items/:id
 */
export class CartApiClient extends BaseApiClient {
  readonly cartId: string;

  constructor(request: APIRequestContext, baseUrl: string, cartId = randomUUID()) {
    super(request, baseUrl);
    this.cartId = cartId;
  }

  /** GET /api/shop/cart, optionally priced for a delivery method. */
  getCart(delivery?: DeliveryMethod): Promise<APIResponse> {
    const query = delivery ? `?delivery=${delivery}` : '';
    return this.getResource(`/api/shop/cart${query}`, { headers: this.cartHeaders() });
  }

  private cartHeaders(): Record<string, string> {
    return { [CART_HEADER]: this.cartId };
  }
}
