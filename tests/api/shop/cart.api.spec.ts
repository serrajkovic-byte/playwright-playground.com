import type { APIResponse } from '@playwright/test';
import { Severity } from 'allure-js-commons';

import type { CartApiClient } from '../../../src/api/clients/cart-api.client';
import type { ShopApiClient } from '../../../src/api/clients/shop-api.client';
import { assertCart, type Cart } from '../../../src/api/schemas/cart.schema';
import { assertApiErrorBody, assertProductDetails } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const ALLURE = { epic: 'Shop', feature: 'Cart' };

// Prices are in cents and come from the product API.
const COMPACT_HD_TV = { slug: 'compact-hd-tv', name: 'Compact HD TV', unitCents: 19900 };
const AURORA_OLED_TV = { slug: 'aurora-oled-tv', name: 'Aurora OLED TV' };
const AURORA_4K_TV = {
  slug: 'aurora-4k-tv',
  name: 'Aurora 4K TV',
  optionLabel: 'Screen size',
  small: { option: '55 inch', lineId: 'aurora-4k-tv--55-inch', unitCents: 59999 },
  large: { option: '65 inch', lineId: 'aurora-4k-tv--65-inch', unitCents: 89999 },
};

const QUANTITY_ERROR = 'quantity must be an integer between 1 and 99';

async function readCart(response: APIResponse): Promise<Cart> {
  const body: unknown = await response.json();
  assertCart(body);
  return body;
}

async function getStock(shopApi: ShopApiClient, slug: string): Promise<number> {
  const response = await shopApi.getProductBySlug(slug);
  const body: unknown = await response.json();
  assertProductDetails(body);
  return body.stock;
}

async function expectCartToBeEmpty(cartApi: CartApiClient): Promise<void> {
  const cart = await readCart(await cartApi.getCart());
  expect(cart.itemCount).toBe(0);
  expect(cart.items).toEqual([]);
}

test.describe('Cart API', () => {
  test('CART-01: a new cart is empty with zero totals', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.getCart();

    expect(response.status()).toBe(200);
    const cart = await readCart(response);

    expect(cart.id).toBe(cartApi.cartId);
    expect(cart.items).toEqual([]);
    expect(cart.itemCount).toBe(0);
    expect(cart.subtotalCents).toBe(0);
    expect(cart.discountCents).toBe(0);
    expect(cart.deliveryCents).toBe(0);
    expect(cart.totalCents).toBe(0);
  });

  test('CART-02: adding a simple product creates one correct line', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);

    expect(cart.itemCount).toBe(1);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      id: COMPACT_HD_TV.slug,
      slug: COMPACT_HD_TV.slug,
      name: COMPACT_HD_TV.name,
      quantity: 1,
      unitCents: COMPACT_HD_TV.unitCents,
      lineCents: COMPACT_HD_TV.unitCents,
    });
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents);

    // The cart keeps the item when it is read again.
    const reread = await readCart(await cartApi.getCart());
    expect(reread.itemCount).toBe(1);
    expect(reread.items[0]?.slug).toBe(COMPACT_HD_TV.slug);
  });

  test('CART-02: adding a product with an option prices the chosen option', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.large.option,
    });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);

    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      id: AURORA_4K_TV.large.lineId,
      slug: AURORA_4K_TV.slug,
      option: AURORA_4K_TV.large.option,
      optionLabel: AURORA_4K_TV.optionLabel,
      quantity: 1,
      unitCents: AURORA_4K_TV.large.unitCents,
      lineCents: AURORA_4K_TV.large.unitCents,
    });
    expect(cart.subtotalCents).toBe(AURORA_4K_TV.large.unitCents);
  });

  test('CART-03: adding the same product twice merges the line', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    const response = await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);

    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      slug: COMPACT_HD_TV.slug,
      quantity: 2,
      lineCents: COMPACT_HD_TV.unitCents * 2,
    });
    expect(cart.itemCount).toBe(2);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents * 2);
  });

  test('CART-03: adding the same product and option twice merges the line', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const item = { slug: AURORA_4K_TV.slug, quantity: 1, option: AURORA_4K_TV.large.option };
    await cartApi.addItem(item);
    const response = await cartApi.addItem(item);

    expect(response.status()).toBe(201);
    const cart = await readCart(response);

    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      id: AURORA_4K_TV.large.lineId,
      quantity: 2,
      lineCents: AURORA_4K_TV.large.unitCents * 2,
    });
    expect(cart.itemCount).toBe(2);
  });

  test('CART-04: the same product with different options creates two lines', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.MINOR });

    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.small.option,
    });
    const response = await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.large.option,
    });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);

    expect(cart.items).toHaveLength(2);
    expect(cart.items.map((item) => item.id).sort()).toEqual(
      [AURORA_4K_TV.small.lineId, AURORA_4K_TV.large.lineId].sort(),
    );
    expect(cart.items).toContainEqual(
      expect.objectContaining({
        option: AURORA_4K_TV.small.option,
        unitCents: AURORA_4K_TV.small.unitCents,
      }),
    );
    expect(cart.items).toContainEqual(
      expect.objectContaining({
        option: AURORA_4K_TV.large.option,
        unitCents: AURORA_4K_TV.large.unitCents,
      }),
    );
    expect(cart.itemCount).toBe(2);
    expect(cart.subtotalCents).toBe(AURORA_4K_TV.small.unitCents + AURORA_4K_TV.large.unitCents);
  });

  const invalidAddRequests = [
    {
      name: 'an unknown slug',
      data: { slug: 'does-not-exist', quantity: 1 },
      status: 404,
      error: 'Product not found',
    },
    {
      name: 'a missing slug',
      data: { quantity: 1 },
      status: 404,
      error: 'Product not found',
    },
    {
      name: 'quantity 0',
      data: { slug: COMPACT_HD_TV.slug, quantity: 0 },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'a negative quantity',
      data: { slug: COMPACT_HD_TV.slug, quantity: -1 },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'a decimal quantity',
      data: { slug: COMPACT_HD_TV.slug, quantity: 1.5 },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'a text quantity',
      data: { slug: COMPACT_HD_TV.slug, quantity: 'abc' },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'a quantity above the maximum of 99',
      data: { slug: COMPACT_HD_TV.slug, quantity: 100 },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'a huge quantity',
      data: { slug: COMPACT_HD_TV.slug, quantity: 999999 },
      status: 400,
      error: QUANTITY_ERROR,
    },
    {
      name: 'an option that does not exist',
      data: { slug: AURORA_4K_TV.slug, quantity: 1, option: 'bogus' },
      status: 400,
      error: 'option must be one of: 55 inch, 65 inch',
    },
    {
      name: 'a sold-out product',
      data: { slug: 'cinema-qled-tv', quantity: 1 },
      status: 409,
      error: 'Cinema QLED TV is sold out',
      code: 'SOLD_OUT',
    },
  ];

  for (const { name, data, status, error, code } of invalidAddRequests) {
    test(`CART-05: rejects ${name}`, async ({ cartApi }) => {
      await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

      const response = await cartApi.addItemRaw(data);

      expect(response.status()).toBe(status);
      const errorBody: unknown = await response.json();
      assertApiErrorBody(errorBody);
      expect(errorBody).toEqual(code ? { error, code } : { error });

      await expectCartToBeEmpty(cartApi);
    });
  }

  test('CART-05: rejects a quantity above the available stock', async ({ cartApi, shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const stock = await getStock(shopApi, AURORA_OLED_TV.slug);

    const response = await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: stock + 1 });

    expect(response.status()).toBe(409);
    const errorBody: unknown = await response.json();
    assertApiErrorBody(errorBody);
    expect(errorBody).toEqual({
      error: `Only ${stock} of ${AURORA_OLED_TV.name} available`,
      code: 'STOCK_LIMIT',
    });

    await expectCartToBeEmpty(cartApi);
  });

  test('CART-05: accepts a quantity equal to the available stock', async ({ cartApi, shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const stock = await getStock(shopApi, AURORA_OLED_TV.slug);

    const response = await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: stock });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);
    expect(cart.items[0]).toMatchObject({ slug: AURORA_OLED_TV.slug, quantity: stock });
  });

  // The next three tests document what the API really does. The scenario list calls
  // these inputs invalid, but the API accepts them. Report it if that is a defect.
  test('CART-05: a missing quantity defaults to 1', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.addItemRaw({ slug: COMPACT_HD_TV.slug });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);
    expect(cart.items[0]).toMatchObject({ slug: COMPACT_HD_TV.slug, quantity: 1 });
  });

  test('CART-05: a missing option defaults to the first choice', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.addItemRaw({ slug: AURORA_4K_TV.slug, quantity: 1 });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);
    expect(cart.items[0]).toMatchObject({
      id: AURORA_4K_TV.small.lineId,
      option: AURORA_4K_TV.small.option,
      unitCents: AURORA_4K_TV.small.unitCents,
    });
  });

  test('CART-05: an option on a product without options is ignored', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.addItemRaw({
      slug: COMPACT_HD_TV.slug,
      quantity: 1,
      option: '65 inch',
    });

    expect(response.status()).toBe(201);
    const cart = await readCart(response);
    expect(cart.items[0]).toMatchObject({ id: COMPACT_HD_TV.slug, quantity: 1 });
    expect(cart.items[0]?.option).toBeUndefined();
  });
});
