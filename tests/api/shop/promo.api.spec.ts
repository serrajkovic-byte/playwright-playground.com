import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '../../../src/fixtures/test';
import { assertCart, type Cart } from '../../../src/api/schemas/cart.schema';
import type { CartApiClient } from '../../../src/api/clients/cart-api.client';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const PROMO_ROUTE = '/api/shop/cart/promo';
const PROMO_MINIMUM_SPEND_CENTS = 20_000;
const PROMO_TEST_CART_SUBTOTAL_CENTS = 22_800;

async function readCartTotalCents(request: APIRequestContext, cartId: string): Promise<number> {
  return (await readCartById(request, cartId)).totalCents;
}

async function readCartById(request: APIRequestContext, cartId: string): Promise<Cart> {
  const response = await request.get('/api/shop/cart', {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(response, 'Reading the test cart failed').toBeOK();

  const body: unknown = await response.json();
  assertCart(body);
  return body;
}

async function removePromo(request: APIRequestContext, cartId: string): Promise<void> {
  const response = await request.delete(PROMO_ROUTE, {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(response, 'Removing the test promo failed').toBeOK();
}

async function readCart(cartApi: CartApiClient): Promise<Cart> {
  const response = await cartApi.getCart();
  await expect(response, 'Reading the test cart failed').toBeOK();

  const body: unknown = await response.json();
  assertCart(body);
  return body;
}

test('PROMO-API-01: applies SAVE10 and updates the cart total by 10%', async ({
  request,
  cartWithItems,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.CRITICAL,
  });
  const headers = { 'X-Shop-Cart': cartWithItems.cartId };
  const originalTotal = await readCartTotalCents(request, cartWithItems.cartId);
  let promoApplied = false;

  try {
    const response = await request.post(PROMO_ROUTE, {
      headers,
      data: { code: 'SAVE10' },
    });
    await expect(response, 'Applying SAVE10 failed').toBeOK();
    promoApplied = true;

    const discountedTotal = await readCartTotalCents(request, cartWithItems.cartId);
    const expectedDiscount = Math.round((originalTotal * 10) / 100);
    expect(discountedTotal).toBe(originalTotal - expectedDiscount);
  } finally {
    if (promoApplied) {
      await removePromo(request, cartWithItems.cartId);
    }
  }
});

for (const rejectedPromo of [
  { id: 'PROMO-API-02', code: '', name: 'an empty promo code' },
  { id: 'PROMO-API-03', code: 'NOT-A-REAL-PROMO-CODE', name: 'an unknown promo code' },
  { id: 'PROMO-API-04', code: 'SUMMER25', name: 'the expired SUMMER25 promo code' },
]) {
  test(`${rejectedPromo.id}: API rejects ${rejectedPromo.name}`, async ({
    request,
    cartWithItems,
  }) => {
    await setAllureLabels({
      epic: 'Shop',
      feature: 'Promo',
      severity: Severity.NORMAL,
    });
    const headers = { 'X-Shop-Cart': cartWithItems.cartId };
    const originalTotal = await readCartTotalCents(request, cartWithItems.cartId);
    let promoApplied = false;

    try {
      const response = await request.post(PROMO_ROUTE, {
        headers,
        data: { code: rejectedPromo.code },
      });
      promoApplied = response.ok();

      expect(response.status()).toBeGreaterThanOrEqual(400);
      expect(response.status()).toBeLessThan(500);
      if (rejectedPromo.code === '' || rejectedPromo.code === 'NOT-A-REAL-PROMO-CODE') {
        const body: unknown = await response.json();
        if (
          typeof body !== 'object' ||
          body === null ||
          !('error' in body) ||
          typeof body.error !== 'string' ||
          !('code' in body) ||
          typeof body.code !== 'string'
        ) {
          throw new Error('Rejected promo response did not contain an error and code.');
        }

        expect(body.error).toBe('This promo code does not exist.');
        expect(body.code).toBe('PROMO_UNKNOWN');
      }
      expect(await readCartTotalCents(request, cartWithItems.cartId)).toBe(originalTotal);
    } finally {
      if (promoApplied) {
        await removePromo(request, cartWithItems.cartId);
      }
    }
  });
}

test('PROMO-API-05: API rejects WELCOME20 below its $200 minimum', async ({
  request,
  cartWithItems,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });

  const cartId = cartWithItems.cartId;
  const headers = { 'X-Shop-Cart': cartId };
  const originalCart = await readCartById(request, cartId);

  // The fixture uses the $199 Compact HD TV.
  expect(originalCart.subtotalCents).toBeLessThan(PROMO_MINIMUM_SPEND_CENTS);

  let promoApplied = false;

  try {
    const response = await request.post(PROMO_ROUTE, {
      headers,
      data: { code: 'WELCOME20' },
    });
    promoApplied = response.ok();

    expect(response.status()).toBe(200);

    const body: unknown = await response.json();

    if (
      typeof body !== 'object' ||
      body === null ||
      !('promoWarning' in body) ||
      typeof body.promoWarning !== 'string' ||
      !('discountCents' in body) ||
      typeof body.discountCents !== 'number' ||
      !('subtotalCents' in body) ||
      typeof body.subtotalCents !== 'number' ||
      !('totalCents' in body) ||
      typeof body.totalCents !== 'number'
    ) {
      throw new Error('Rejected WELCOME20 response did not contain the expected cart fields.');
    }

    expect(body.promoWarning).toBe('WELCOME20 needs a minimum spend of $200.00.');
    expect(body.discountCents).toBe(0);
    expect(body.subtotalCents).toBe(originalCart.subtotalCents);
    expect(body.totalCents).toBe(originalCart.totalCents);

    const cartAfterRejection = await readCartById(request, cartId);
    expect(cartAfterRejection.subtotalCents).toBe(originalCart.subtotalCents);
    expect(cartAfterRejection.totalCents).toBe(originalCart.totalCents);
  } finally {
    // Protects against a regression that applies the promo instead of rejecting it.
    if (promoApplied) {
      await removePromo(request, cartId);
    }
  }
});

test('PROMO-API-06: API applies WELCOME20 to a cart above $200', async ({
  request,
  cartWithItems,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });

  const cartId = cartWithItems.cartId;
  const headers = { 'X-Shop-Cart': cartId };

  const addMouseResponse = await request.post('/api/shop/cart/items', {
    headers,
    data: { slug: 'wireless-mouse', quantity: 1, option: null },
  });
  await expect(addMouseResponse, 'Adding the Wireless Mouse failed').toBeOK();

  const originalCart = await readCartById(request, cartId);
  expect(originalCart.items).toHaveLength(2);
  expect(originalCart.items.map((item) => item.slug).sort()).toEqual([
    'compact-hd-tv',
    'wireless-mouse',
  ]);
  expect(originalCart.items.every((item) => item.quantity === 1)).toBe(true);
  expect(originalCart.subtotalCents).toBe(PROMO_TEST_CART_SUBTOTAL_CENTS);
  expect(originalCart.subtotalCents).toBeGreaterThanOrEqual(PROMO_MINIMUM_SPEND_CENTS);

  let promoApplied = false;

  try {
    const response = await request.post(PROMO_ROUTE, {
      headers,
      data: { code: 'WELCOME20' },
    });
    promoApplied = response.ok();
    await expect(response, 'Applying WELCOME20 failed').toBeOK();

    const discountedCart = await readCartById(request, cartId);
    expect(discountedCart.promo).toBe('WELCOME20');
    expect(discountedCart.totalCents).toBe(
      discountedCart.subtotalCents - discountedCart.discountCents + discountedCart.deliveryCents,
    );
    expect(discountedCart.totalCents).toBeLessThan(originalCart.totalCents);
  } finally {
    if (promoApplied) {
      await removePromo(request, cartId);
    }
  }
});

test('PROMO-API-07: applying WELCOME20 replaces SAVE10', async ({ cartApi }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });

  await expect(
    await cartApi.addItem({ slug: 'compact-hd-tv', quantity: 1 }),
    'Adding the Compact HD TV failed',
  ).toBeOK();
  await expect(
    await cartApi.addItem({ slug: 'wireless-mouse', quantity: 1 }),
    'Adding the Wireless Mouse failed',
  ).toBeOK();

  const originalCart = await readCart(cartApi);
  expect(originalCart.subtotalCents).toBe(PROMO_TEST_CART_SUBTOTAL_CENTS);
  expect(originalCart.items).toHaveLength(2);
  expect(originalCart.items.every((item) => item.quantity === 1)).toBe(true);

  let promoApplied = false;
  try {
    const firstPromo = await cartApi.applyPromo('SAVE10');
    await expect(firstPromo, 'Applying SAVE10 failed').toBeOK();
    promoApplied = true;

    const cartWithFirstPromo = await readCart(cartApi);
    expect(cartWithFirstPromo.promo).toBe('SAVE10');
    expect(cartWithFirstPromo.discountCents).toBe(
      Math.round((originalCart.subtotalCents * 10) / 100),
    );

    const secondPromo = await cartApi.applyPromo('WELCOME20');
    await expect(secondPromo, 'Applying WELCOME20 as a second code failed').toBeOK();

    const cartWithSecondPromo = await readCart(cartApi);
    expect(cartWithSecondPromo.promo).toBe('WELCOME20');
    expect(cartWithSecondPromo.discountCents).not.toBe(cartWithFirstPromo.discountCents);
    expect(cartWithSecondPromo.totalCents).toBe(
      cartWithSecondPromo.subtotalCents -
        cartWithSecondPromo.discountCents +
        cartWithSecondPromo.deliveryCents,
    );
  } finally {
    if (promoApplied) {
      const cleanup = await cartApi.removePromo();
      await expect(cleanup, 'Removing the test promo failed').toBeOK();
    }
  }
});

test('PROMO-API-08: SAVE10 recalculates and persists through cart changes', async ({ cartApi }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });

  const initialAdd = await cartApi.addItem({ slug: 'compact-hd-tv', quantity: 1 });
  await expect(initialAdd, 'Adding the Compact HD TV failed').toBeOK();
  const initialCart = await readCart(cartApi);
  const compactTv = initialCart.items.find((item) => item.slug === 'compact-hd-tv');
  if (!compactTv) {
    throw new Error('The Compact HD TV was not present in the test cart.');
  }

  let promoApplied = false;
  try {
    const applied = await cartApi.applyPromo('SAVE10');
    await expect(applied, 'Applying SAVE10 failed').toBeOK();
    promoApplied = true;

    const discountedCart = await readCart(cartApi);
    expect(discountedCart.promo).toBe('SAVE10');
    expect(discountedCart.discountCents).toBe(
      Math.round((discountedCart.subtotalCents * 10) / 100),
    );

    const addMouse = await cartApi.addItem({ slug: 'wireless-mouse', quantity: 1 });
    await expect(addMouse, 'Adding the Wireless Mouse failed').toBeOK();
    const expandedCart = await readCart(cartApi);
    expect(expandedCart.promo).toBe('SAVE10');
    expect(expandedCart.discountCents).toBe(Math.round((expandedCart.subtotalCents * 10) / 100));

    const mouse = expandedCart.items.find((item) => item.slug === 'wireless-mouse');
    if (!mouse) {
      throw new Error('The Wireless Mouse was not present in the test cart.');
    }
    const removeMouse = await cartApi.removeItem(mouse.id);
    await expect(removeMouse, 'Removing the Wireless Mouse failed').toBeOK();

    const reducedCart = await readCart(cartApi);
    expect(reducedCart.promo).toBe('SAVE10');
    expect(reducedCart.discountCents).toBe(Math.round((reducedCart.subtotalCents * 10) / 100));

    const emptyCart = await cartApi.removeItem(compactTv.id);
    await expect(emptyCart, 'Emptying the test cart failed').toBeOK();
    const afterEmpty = await readCart(cartApi);
    expect(afterEmpty.items).toHaveLength(0);
    expect(afterEmpty.promo).toBe('SAVE10');
    expect(afterEmpty.discountCents).toBe(0);

    const refill = await cartApi.addItem({ slug: 'wireless-mouse', quantity: 1 });
    await expect(refill, 'Adding an item to the emptied cart failed').toBeOK();
    const refilledCart = await readCart(cartApi);
    expect(refilledCart.promo).toBe('SAVE10');
    expect(refilledCart.discountCents).toBe(Math.round((refilledCart.subtotalCents * 10) / 100));
  } finally {
    if (promoApplied) {
      const cleanup = await cartApi.removePromo();
      await expect(cleanup, 'Removing the test promo failed').toBeOK();
    }
  }
});

test('PROMO-API-09: removing SAVE10 restores the original cart total', async ({
  request,
  cartWithItems,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });
  const headers = { 'X-Shop-Cart': cartWithItems.cartId };
  const originalTotal = await readCartTotalCents(request, cartWithItems.cartId);
  let promoApplied = false;

  try {
    const applied = await request.post(PROMO_ROUTE, {
      headers,
      data: { code: 'SAVE10' },
    });
    await expect(applied, 'Applying SAVE10 failed').toBeOK();
    promoApplied = true;

    const discountedTotal = await readCartTotalCents(request, cartWithItems.cartId);
    const expectedDiscount = Math.round((originalTotal * 10) / 100);
    expect(discountedTotal).toBe(originalTotal - expectedDiscount);

    await removePromo(request, cartWithItems.cartId);
    promoApplied = false;

    expect(await readCartTotalCents(request, cartWithItems.cartId)).toBe(originalTotal);
  } finally {
    if (promoApplied) {
      await removePromo(request, cartWithItems.cartId);
    }
  }
});
