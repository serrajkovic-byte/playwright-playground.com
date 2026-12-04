import type { APIResponse } from '@playwright/test';

import { BaseApiClient } from './base-api.client';

export class ShopApiClient extends BaseApiClient {
  /** GET /api/shop/products, optionally filtered by a product search query. */
  getProducts(query?: string): Promise<APIResponse> {
    const search = query === undefined ? '' : `?q=${encodeURIComponent(query)}`;
    return this.getResource(`/api/shop/products${search}`);
  }

  /** GET /api/shop/products/:slug (the "getBySlug" from task T24). */
  getProductBySlug(slug: string): Promise<APIResponse> {
    return this.getResource(`/api/shop/products/${encodeURIComponent(slug)}`);
  }
}
