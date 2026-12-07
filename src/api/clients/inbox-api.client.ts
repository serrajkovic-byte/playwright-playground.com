import { expect, type APIResponse } from '@playwright/test';
import type { InboxMessage, ShopInboxResponse } from '../schemas/order.schema';
import { BaseApiClient } from './base-api.client';

export class InboxApiClient extends BaseApiClient {
  list(email?: string): Promise<APIResponse> {
    const path =
      email === undefined
        ? '/api/shop/inbox'
        : `/api/shop/inbox?email=${encodeURIComponent(email)}`;
    return this.getResource(path);
  }

  async expectMessage(
    email: string,
    expected: Record<string, unknown> & Pick<InboxMessage, 'id' | 'subject'>,
    timeout = 5_000,
  ): Promise<void> {
    await expect
      .poll(
        async () => {
          const response = await this.list(email);
          expect(response.status()).toBe(200);
          const body = (await response.json()) as ShopInboxResponse;
          return body.messages.find(
            (message) => message.id === expected.id && message.subject === expected.subject,
          );
        },
        { timeout },
      )
      .toMatchObject(expected);
  }
}
