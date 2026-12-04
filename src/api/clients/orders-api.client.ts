import type { APIResponse } from '@playwright/test';
import type { OrderPayload } from '../schemas/order.schema';
import { BaseApiClient } from './base-api.client';

export type ShopApiHeaders = Record<string, string>;

export class OrdersApiClient extends BaseApiClient {
  create(headers: ShopApiHeaders, payload: OrderPayload): Promise<APIResponse> {
    return this.post('/api/shop/orders', { headers, data: payload });
  }

  list(headers?: ShopApiHeaders): Promise<APIResponse> {
    return this.getResource('/api/shop/orders', headers ? { headers } : undefined);
  }

  get(orderId: string, headers?: ShopApiHeaders): Promise<APIResponse> {
    return this.getResource(
      `/api/shop/orders/${encodeURIComponent(orderId)}`,
      headers ? { headers } : undefined,
    );
  }

  cancel(orderId: string, headers?: ShopApiHeaders): Promise<APIResponse> {
    return this.post(
      `/api/shop/orders/${encodeURIComponent(orderId)}/cancel`,
      headers ? { headers } : undefined,
    );
  }
}
