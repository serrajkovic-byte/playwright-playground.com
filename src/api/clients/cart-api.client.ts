import { randomUUID } from 'node:crypto';

import type { APIRequestContext, APIResponse } from '@playwright/test';

import { assertCart } from '../schemas/cart.schema';
import { BaseApiClient } from './base-api.client';

/** The shop identifies a cart by this request header. */
export const CART_HEADER = 'X-Shop-Cart';

export type DeliveryMethod = 'standard' | 'express';

export type AddItemRequest = {
  slug: string;
  quantity: number;
  /** Name of the chosen option choice, for example "65 inch". */
  option?: string;
};

const PROMO_ROUTE = '/api/shop/cart/promo';

/**
 * Client for the cart endpoints. One instance is one cart: the cart id is a
 * UUID that the client chooses and sends in the X-Shop-Cart header, so a new
 * instance per test gives every test its own isolated cart.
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

  /** POST /api/shop/cart/promo */
  applyPromo(code: string): Promise<APIResponse> {
    return this.post(PROMO_ROUTE, { headers: this.cartHeaders(), data: { code } });
  }

  /** DELETE /api/shop/cart/promo */
  removePromo(): Promise<APIResponse> {
    return this.delete(PROMO_ROUTE, { headers: this.cartHeaders() });
  }

  /** POST /api/shop/cart/items */
  addItem(item: AddItemRequest): Promise<APIResponse> {
    return this.addItemRaw(item);
  }

  /** POST /api/shop/cart/items with any body. Use it to send invalid payloads. */
  addItemRaw(data: unknown): Promise<APIResponse> {
    return this.post('/api/shop/cart/items', { headers: this.cartHeaders(), data });
  }

  /** PATCH /api/shop/cart/items/:id, where id is the cart line id. */
  updateItem(id: string, quantity: number): Promise<APIResponse> {
    return this.updateItemRaw(id, { quantity });
  }

  /** PATCH /api/shop/cart/items/:id with any body. Use it to send invalid payloads. */
  updateItemRaw(id: string, data: unknown): Promise<APIResponse> {
    return this.patch(`/api/shop/cart/items/${encodeURIComponent(id)}`, {
      headers: this.cartHeaders(),
      data,
    });
  }

  /** DELETE /api/shop/cart/items/:id */
  removeItem(id: string): Promise<APIResponse> {
    return this.delete(`/api/shop/cart/items/${encodeURIComponent(id)}`, {
      headers: this.cartHeaders(),
    });
  }

  /** Removes every line from this cart. Used by the fixture to clean up after a test. */
  async clear(): Promise<void> {
    const response = await this.getCart();
    if (!response.ok()) {
      throw new Error(`Reading the cart for cleanup failed with status ${response.status()}.`);
    }

    const body: unknown = await response.json();
    assertCart(body);

    for (const item of body.items) {
      const deleted = await this.removeItem(item.id);
      if (!deleted.ok()) {
        throw new Error(`Cleaning up cart item ${item.id} failed with status ${deleted.status()}.`);
      }
    }
  }

  private cartHeaders(): Record<string, string> {
    return { [CART_HEADER]: this.cartId };
  }
}
