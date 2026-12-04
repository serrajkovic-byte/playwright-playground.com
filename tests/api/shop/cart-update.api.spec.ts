import type { APIResponse } from '@playwright/test';
import { Severity } from 'allure-js-commons';

import type { CartApiClient } from '../../../src/api/clients/cart-api.client';
import type { ShopApiClient } from '../../../src/api/clients/shop-api.client';
import { assertCart, type Cart } from '../../../src/api/schemas/cart.schema';
import { assertApiErrorBody, assertProductDetails } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const CART = { epic: 'Shop', feature: 'Cart' };
const DELIVERY = { epic: 'Shop', feature: 'Delivery' };

// Prices are in cents and come from the product API.
const COMPACT_HD_TV = { slug: 'compact-hd-tv', name: 'Compact HD TV', unitCents: 19900 };
const AURORA_OLED_TV = { slug: 'aurora-oled-tv', name: 'Aurora OLED TV', unitCents: 149900 };
const AURORA_4K_TV = {
  slug: 'aurora-4k-tv',
  small: { option: '55 inch', lineId: 'aurora-4k-tv--55-inch', unitCents: 59999 },
  large: { option: '65 inch', lineId: 'aurora-4k-tv--65-inch', unitCents: 89999 },
};

const QUANTITY_ERROR = 'quantity must be an integer between 1 and 99';
const ITEM_NOT_IN_CART = 'Item is not in the cart';

// Delivery rules of the shop, in cents.
const FREE_DELIVERY_THRESHOLD_CENTS = 50000;
const STANDARD_DELIVERY_CENTS = 999;
const EXPRESS_DELIVERY_CENTS = 1999;

async function readCart(response: APIResponse): Promise<Cart> {
  const body: unknown = await response.json();
  assertCart(body);
  return body;
}

async function getCurrentCart(cartApi: CartApiClient): Promise<Cart> {
  return readCart(await cartApi.getCart());
}

function findLine(cart: Cart, id: string): Cart['items'][number] | undefined {
  return cart.items.find((item) => item.id === id);
}

async function getStock(shopApi: ShopApiClient, slug: string): Promise<number> {
  const response = await shopApi.getProductBySlug(slug);
  const body: unknown = await response.json();
  assertProductDetails(body);
  return body.stock;
}

test.describe('Cart API: update quantity', () => {
  test('CART-06: updating the quantity updates the line and the totals', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.updateItem(COMPACT_HD_TV.slug, 3);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.items).toHaveLength(1);
    expect(findLine(cart, COMPACT_HD_TV.slug)).toMatchObject({
      quantity: 3,
      unitCents: COMPACT_HD_TV.unitCents,
      lineCents: COMPACT_HD_TV.unitCents * 3,
    });
    expect(cart.itemCount).toBe(3);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents * 3);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents * 3);

    // The change is kept when the cart is read again.
    const reread = await getCurrentCart(cartApi);
    expect(findLine(reread, COMPACT_HD_TV.slug)?.quantity).toBe(3);
  });

  test('CART-06: updating the quantity of an option line uses its option price', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...CART, severity: Severity.CRITICAL });
    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.large.option,
    });

    const response = await cartApi.updateItem(AURORA_4K_TV.large.lineId, 2);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(findLine(cart, AURORA_4K_TV.large.lineId)).toMatchObject({
      quantity: 2,
      lineCents: AURORA_4K_TV.large.unitCents * 2,
    });
    expect(cart.subtotalCents).toBe(AURORA_4K_TV.large.unitCents * 2);
  });

  test('CART-06: updating one line leaves the other lines unchanged', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const response = await cartApi.updateItem(COMPACT_HD_TV.slug, 4);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(findLine(cart, COMPACT_HD_TV.slug)).toMatchObject({ quantity: 4 });
    expect(findLine(cart, AURORA_OLED_TV.slug)).toMatchObject({
      quantity: 1,
      lineCents: AURORA_OLED_TV.unitCents,
    });
    expect(cart.itemCount).toBe(5);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents * 4 + AURORA_OLED_TV.unitCents);
  });

  test('CART-06: updating to the same quantity changes nothing', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 2 });

    const response = await cartApi.updateItem(COMPACT_HD_TV.slug, 2);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(findLine(cart, COMPACT_HD_TV.slug)?.quantity).toBe(2);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents * 2);
  });

  test('CART-06: decreasing the quantity lowers the totals', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 3 });

    const response = await cartApi.updateItem(COMPACT_HD_TV.slug, 1);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(findLine(cart, COMPACT_HD_TV.slug)).toMatchObject({
      quantity: 1,
      lineCents: COMPACT_HD_TV.unitCents,
    });
    expect(cart.itemCount).toBe(1);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents);
  });

  const invalidQuantities = [
    { name: 'quantity 0', data: { quantity: 0 } },
    { name: 'a negative quantity', data: { quantity: -1 } },
    { name: 'a decimal quantity', data: { quantity: 1.5 } },
    { name: 'a text quantity', data: { quantity: 'abc' } },
    { name: 'a quantity above the maximum of 99', data: { quantity: 100 } },
    { name: 'a huge quantity', data: { quantity: 999999 } },
    { name: 'a missing quantity', data: {} },
  ];

  for (const { name, data } of invalidQuantities) {
    test(`CART-06: rejects ${name}`, async ({ cartApi }) => {
      await setAllureLabels({ ...CART, severity: Severity.NORMAL });
      await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

      const response = await cartApi.updateItemRaw(COMPACT_HD_TV.slug, data);

      expect(response.status()).toBe(400);
      const errorBody: unknown = await response.json();
      assertApiErrorBody(errorBody);
      expect(errorBody).toEqual({ error: QUANTITY_ERROR });

      // The line keeps its old quantity.
      const cart = await getCurrentCart(cartApi);
      expect(findLine(cart, COMPACT_HD_TV.slug)?.quantity).toBe(1);
    });
  }

  test('CART-06: rejects a quantity above the available stock', async ({ cartApi, shopApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    const stock = await getStock(shopApi, AURORA_OLED_TV.slug);
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const response = await cartApi.updateItem(AURORA_OLED_TV.slug, stock + 1);

    expect(response.status()).toBe(409);
    const errorBody: unknown = await response.json();
    assertApiErrorBody(errorBody);
    expect(errorBody).toEqual({
      error: `Only ${stock} of ${AURORA_OLED_TV.name} available`,
      code: 'STOCK_LIMIT',
    });

    const cart = await getCurrentCart(cartApi);
    expect(findLine(cart, AURORA_OLED_TV.slug)?.quantity).toBe(1);
  });

  test('CART-06: accepts a quantity equal to the available stock', async ({ cartApi, shopApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    const stock = await getStock(shopApi, AURORA_OLED_TV.slug);
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const response = await cartApi.updateItem(AURORA_OLED_TV.slug, stock);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(findLine(cart, AURORA_OLED_TV.slug)?.quantity).toBe(stock);
  });

  test('CART-06: updating a line that is not in the cart returns 404', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.updateItem('does-not-exist', 1);

    expect(response.status()).toBe(404);
    const errorBody: unknown = await response.json();
    assertApiErrorBody(errorBody);
    expect(errorBody).toEqual({ error: ITEM_NOT_IN_CART });
  });
});

test.describe('Cart API: remove a line', () => {
  test('CART-07: deleting a line removes it and updates the totals', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const response = await cartApi.removeItem(COMPACT_HD_TV.slug);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.items).toHaveLength(1);
    expect(findLine(cart, COMPACT_HD_TV.slug)).toBeUndefined();
    expect(findLine(cart, AURORA_OLED_TV.slug)).toMatchObject({ quantity: 1 });
    expect(cart.itemCount).toBe(1);
    expect(cart.subtotalCents).toBe(AURORA_OLED_TV.unitCents);
    expect(cart.totalCents).toBe(AURORA_OLED_TV.unitCents);

    // The line stays removed when the cart is read again.
    const reread = await getCurrentCart(cartApi);
    expect(findLine(reread, COMPACT_HD_TV.slug)).toBeUndefined();
  });

  test('CART-07: deleting the last line leaves an empty cart', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 2 });

    const response = await cartApi.removeItem(COMPACT_HD_TV.slug);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.items).toEqual([]);
    expect(cart.itemCount).toBe(0);
    expect(cart.subtotalCents).toBe(0);
    expect(cart.totalCents).toBe(0);
  });

  test('CART-07: deleting one option line keeps the other option line', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.small.option,
    });
    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.large.option,
    });

    const response = await cartApi.removeItem(AURORA_4K_TV.large.lineId);

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.items).toHaveLength(1);
    expect(findLine(cart, AURORA_4K_TV.small.lineId)).toMatchObject({
      option: AURORA_4K_TV.small.option,
      lineCents: AURORA_4K_TV.small.unitCents,
    });
    expect(cart.subtotalCents).toBe(AURORA_4K_TV.small.unitCents);
  });

  test('CART-07: deleting a line that is not in the cart returns 404', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.removeItem('does-not-exist');

    expect(response.status()).toBe(404);
    const errorBody: unknown = await response.json();
    assertApiErrorBody(errorBody);
    expect(errorBody).toEqual({ error: ITEM_NOT_IN_CART });

    // The existing line is untouched.
    const cart = await getCurrentCart(cartApi);
    expect(cart.itemCount).toBe(1);
  });

  test('CART-07: deleting the same line twice returns 404 the second time', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const first = await cartApi.removeItem(COMPACT_HD_TV.slug);
    expect(first.status()).toBe(200);

    const second = await cartApi.removeItem(COMPACT_HD_TV.slug);
    expect(second.status()).toBe(404);
    const errorBody: unknown = await second.json();
    assertApiErrorBody(errorBody);
    expect(errorBody).toEqual({ error: ITEM_NOT_IN_CART });
  });
});

test.describe('Cart API: totals', () => {
  test('CART-08: the totals are the sum of the lines', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 2 });
    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 1,
      option: AURORA_4K_TV.large.option,
    });
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });

    const cart = await getCurrentCart(cartApi);

    expect(cart.items).toHaveLength(3);
    for (const item of cart.items) {
      expect(item.lineCents).toBe(item.unitCents * item.quantity);
    }

    const expectedSubtotal =
      COMPACT_HD_TV.unitCents * 2 + AURORA_4K_TV.large.unitCents + AURORA_OLED_TV.unitCents;
    expect(cart.subtotalCents).toBe(expectedSubtotal);
    expect(cart.subtotalCents).toBe(cart.items.reduce((sum, item) => sum + item.lineCents, 0));
    expect(cart.itemCount).toBe(cart.items.reduce((sum, item) => sum + item.quantity, 0));
    expect(cart.itemCount).toBe(4);

    // No promo code and no delivery selected: the total equals the subtotal.
    expect(cart.discountCents).toBe(0);
    expect(cart.deliveryCents).toBe(0);
    expect(cart.totalCents).toBe(cart.subtotalCents - cart.discountCents + cart.deliveryCents);
    expect(cart.totalCents).toBe(expectedSubtotal);
  });

  test('CART-08: all money values are whole cents', async ({ cartApi }) => {
    await setAllureLabels({ ...CART, severity: Severity.CRITICAL });
    await cartApi.addItem({
      slug: AURORA_4K_TV.slug,
      quantity: 3,
      option: AURORA_4K_TV.large.option,
    });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 7 });

    const response = await cartApi.getCart('express');
    const cart = await readCart(response);

    const cartAmounts = [
      cart.itemCount,
      cart.subtotalCents,
      cart.discountCents,
      cart.deliveryCents,
      cart.totalCents,
      cart.freeDeliveryRemainingCents,
    ];
    for (const amount of cartAmounts) {
      expect(Number.isInteger(amount)).toBe(true);
    }
    for (const item of cart.items) {
      expect(Number.isInteger(item.unitCents)).toBe(true);
      expect(Number.isInteger(item.lineCents)).toBe(true);
    }
    expect(cart.totalCents).toBe(cart.subtotalCents - cart.discountCents + cart.deliveryCents);
  });
});

test.describe('Cart API: delivery', () => {
  test('CART-10: without a delivery method no delivery is priced', async ({ cartApi }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.getCart();

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.deliveryCents).toBe(0);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents);
  });

  test('CART-10: standard delivery is priced below the free delivery threshold', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.getCart('standard');

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents);
    expect(cart.deliveryCents).toBe(STANDARD_DELIVERY_CENTS);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents + STANDARD_DELIVERY_CENTS);
  });

  test('CART-10: express delivery adds the express price', async ({ cartApi }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });

    const response = await cartApi.getCart('express');

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.subtotalCents).toBe(COMPACT_HD_TV.unitCents);
    expect(cart.deliveryCents).toBe(EXPRESS_DELIVERY_CENTS);
    expect(cart.totalCents).toBe(COMPACT_HD_TV.unitCents + EXPRESS_DELIVERY_CENTS);
  });

  test('CART-10: standard delivery is free from the free delivery threshold', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 3 });

    const response = await cartApi.getCart('standard');

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.subtotalCents).toBeGreaterThanOrEqual(FREE_DELIVERY_THRESHOLD_CENTS);
    expect(cart.deliveryCents).toBe(0);
    expect(cart.totalCents).toBe(cart.subtotalCents);
  });

  test('CART-10: express delivery is still charged above the free delivery threshold', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 3 });

    const response = await cartApi.getCart('express');

    expect(response.status()).toBe(200);
    const cart = await readCart(response);
    expect(cart.subtotalCents).toBeGreaterThanOrEqual(FREE_DELIVERY_THRESHOLD_CENTS);
    expect(cart.deliveryCents).toBe(EXPRESS_DELIVERY_CENTS);
    expect(cart.totalCents).toBe(cart.subtotalCents + EXPRESS_DELIVERY_CENTS);
  });

  for (const quantity of [1, 2, 3]) {
    test(`CART-10: the amount left for free delivery with ${quantity} x Compact HD TV`, async ({
      cartApi,
    }) => {
      await setAllureLabels({ ...DELIVERY, severity: Severity.NORMAL });
      await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity });

      const cart = await getCurrentCart(cartApi);

      const subtotal = COMPACT_HD_TV.unitCents * quantity;
      expect(cart.subtotalCents).toBe(subtotal);
      expect(cart.freeDeliveryRemainingCents).toBe(
        Math.max(0, FREE_DELIVERY_THRESHOLD_CENTS - subtotal),
      );
    });
  }

  // This test documents what the API really does: a delivery method is priced even
  // when the cart is empty. Report it if that is a defect.
  test('CART-10: an empty cart is still priced for the chosen delivery method', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.NORMAL });

    const standard = await readCart(await cartApi.getCart('standard'));
    expect(standard.itemCount).toBe(0);
    expect(standard.deliveryCents).toBe(STANDARD_DELIVERY_CENTS);
    expect(standard.totalCents).toBe(STANDARD_DELIVERY_CENTS);

    const express = await readCart(await cartApi.getCart('express'));
    expect(express.deliveryCents).toBe(EXPRESS_DELIVERY_CENTS);
    expect(express.totalCents).toBe(EXPRESS_DELIVERY_CENTS);
  });
});
