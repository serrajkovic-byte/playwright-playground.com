import { CartApiClient } from '../api/clients/cart-api.client';
import { ShopApiClient } from '../api/clients/shop-api.client';
import { randomUUID } from 'node:crypto';
import {
  expect,
  test as base,
  type APIRequestContext,
  type BrowserContext,
} from '@playwright/test';
import { AuthApiClient } from '../api/clients/auth-api.client';
import { InboxApiClient } from '../api/clients/inbox-api.client';
import { OrdersApiClient } from '../api/clients/orders-api.client';
import { createUser, type User } from '../data/factories';
import { BasePage } from '../ui/pages/base.page';

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

type AuthenticatedUser = {
  user: User;
  token: string;
  storageState: StorageState;
};

type CartWithItems = {
  cartId: string;
  storageState: StorageState;
};

type Shopper = {
  user: User;
  token: string;
  cartId: string;
};

type ShopperWithCart = {
  user: User;
  token: string;
  cartId: string;
  storageState: StorageState;
};

type TestFixtures = {
  cartApi: CartApiClient;
  shopApi: ShopApiClient;
  basePage: BasePage;
  authApi: AuthApiClient;
  inboxApi: InboxApiClient;
  authedUser: AuthenticatedUser;
  cartWithItems: CartWithItems;
  ordersApi: OrdersApiClient;
  apiShopper: Shopper;
  shopper: Shopper;
  shopperWithCart: ShopperWithCart;
};

type WorkerFixtures = {
  loginUser: User;
};

async function clearTestCart(
  request: APIRequestContext,
  cartUrl: string,
  headers: Record<string, string>,
): Promise<void> {
  const response = await request.get(cartUrl, { headers });
  await expect(response, 'Reading the test cart for cleanup failed').toBeOK();
  const cart: unknown = await response.json();

  if (
    typeof cart !== 'object' ||
    cart === null ||
    !('items' in cart) ||
    !Array.isArray(cart.items)
  ) {
    throw new Error('The test cart did not return an items array.');
  }

  const items: unknown[] = cart.items;
  for (const item of items) {
    if (
      typeof item !== 'object' ||
      item === null ||
      !('id' in item) ||
      typeof item.id !== 'string'
    ) {
      throw new Error('The test cart returned an item without a valid id.');
    }

    const deleted = await request.delete(`${cartUrl}/items/${encodeURIComponent(item.id)}`, {
      headers,
    });
    await expect(deleted, 'Cleaning up the test cart failed').toBeOK();
  }
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  loginUser: [
    async ({ playwright }, use, workerInfo) => {
      const baseURL = workerInfo.project.use.baseURL;
      if (!baseURL) {
        throw new Error('BASE_URL is required for the login user fixture.');
      }

      const request = await playwright.request.newContext({ baseURL });
      try {
        const user = createUser();
        const response = await new AuthApiClient(request, baseURL).register(user);
        expect(response.status(), 'Registering the shared login user failed').toBe(201);
        await use(user);
      } finally {
        await request.dispose();
      }
    },
    { scope: 'worker' },
  ],
  cartApi: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the cart API fixture.');
    }

    const cartApi = new CartApiClient(request, baseURL);
    try {
      await use(cartApi);
    } finally {
      await cartApi.clear();
    }
  },
  shopApi: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the shop API fixture.');
    }

    await use(new ShopApiClient(request, baseURL));
  },
  basePage: async ({ page }, use) => {
    await use(new BasePage(page));
  },
  authApi: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the auth API fixture.');
    }

    await use(new AuthApiClient(request, baseURL));
  },
  inboxApi: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the inbox API fixture.');
    }

    await use(new InboxApiClient(request, baseURL));
  },
  ordersApi: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the orders API fixture.');
    }

    await use(new OrdersApiClient(request, baseURL));
  },
  authedUser: async ({ authApi, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the authenticated user fixture.');
    }

    const user = createUser();
    const response = await authApi.register(user);
    await expect(response, 'Registering the test user failed').toBeOK();
    const body: unknown = await response.json();

    if (
      typeof body !== 'object' ||
      body === null ||
      !('token' in body) ||
      typeof body.token !== 'string' ||
      !body.token
    ) {
      throw new Error('Registration did not return a valid token.');
    }

    await use({
      user,
      token: body.token,
      storageState: {
        cookies: [],
        origins: [
          {
            origin: new URL(baseURL).origin,
            localStorage: [{ name: 'qa-shop-token', value: body.token }],
          },
        ],
      },
    });
  },
  cartWithItems: async ({ request, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the cart fixture.');
    }

    const cartId = randomUUID();
    const headers = { 'X-Shop-Cart': cartId };
    const cartUrl = new URL('/api/shop/cart', baseURL).toString();
    const response = await request.post(`${cartUrl}/items`, {
      headers,
      data: { slug: 'compact-hd-tv', quantity: 1 },
    });
    await expect(response, 'Adding the test cart item failed').toBeOK();

    try {
      await use({
        cartId,
        storageState: {
          cookies: [],
          origins: [
            {
              origin: new URL(baseURL).origin,
              localStorage: [{ name: 'qa-shop-cart', value: cartId }],
            },
          ],
        },
      });
    } finally {
      await clearTestCart(request, cartUrl, headers);
    }
  },
  apiShopper: async ({ request, baseURL, authedUser }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the API shopper fixture.');
    }

    const cartId = randomUUID();
    const cartUrl = new URL('/api/shop/cart', baseURL).toString();
    const headers = { 'X-Shop-Cart': cartId };
    const cartResponse = await request.get(cartUrl, { headers });
    await expect(cartResponse, 'Initializing the test cart failed').toBeOK();

    try {
      await use({ user: authedUser.user, token: authedUser.token, cartId });
    } finally {
      await clearTestCart(request, cartUrl, headers);
    }
  },
  shopper: async ({ context, apiShopper }, use) => {
    await context.addInitScript(
      ({ id, token }) => {
        localStorage.setItem('qa-shop-cart', id);
        localStorage.setItem('qa-shop-token', token);
      },
      { id: apiShopper.cartId, token: apiShopper.token },
    );

    await use(apiShopper);
  },
  shopperWithCart: async ({ authedUser, cartWithItems, baseURL }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for the shopper with cart fixture.');
    }

    await use({
      user: authedUser.user,
      token: authedUser.token,
      cartId: cartWithItems.cartId,
      storageState: {
        cookies: [],
        origins: [
          {
            origin: new URL(baseURL).origin,
            localStorage: [
              { name: 'qa-shop-token', value: authedUser.token },
              { name: 'qa-shop-cart', value: cartWithItems.cartId },
            ],
          },
        ],
      },
    });
  },
});

export { expect };
