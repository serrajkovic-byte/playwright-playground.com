import type { APIRequestContext } from '@playwright/test';
import { expect, test } from '../../../src/fixtures/test';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const PROMO_ROUTE = '/api/shop/cart/promo';

async function readCartTotalCents(request: APIRequestContext, cartId: string): Promise<number> {
  const response = await request.get('/api/shop/cart', {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(response, 'Reading the test cart failed').toBeOK();

  const body: unknown = await response.json();
  if (
    typeof body !== 'object' ||
    body === null ||
    !('totalCents' in body) ||
    typeof body.totalCents !== 'number'
  ) {
    throw new Error('The cart response did not contain a numeric totalCents.');
  }

  return body.totalCents;
}

async function removePromo(request: APIRequestContext, cartId: string): Promise<void> {
  const response = await request.delete(PROMO_ROUTE, {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(response, 'Removing the test promo failed').toBeOK();
}

test('PROMO-01: applies SAVE10 and updates the cart total by 10%', async ({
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

for (const code of ['', 'NOT-A-REAL-PROMO-CODE', 'SUMMER25']) {
  test(`PROMO-02: API rejects ${JSON.stringify(code)}`, async ({ request, cartWithItems }) => {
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
        data: { code },
      });
      promoApplied = response.ok();

      expect(response.status()).toBeGreaterThanOrEqual(400);
      expect(response.status()).toBeLessThan(500);
      if (code === 'NOT-A-REAL-PROMO-CODE') {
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

test('PROMO-02: API rejects WELCOME20 below its $200 minimum', async ({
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
  const originalTotal = await readCartTotalCents(request, cartId);

  // The fixture uses the $199 Compact HD TV.
  expect(originalTotal).toBeLessThan(20_000);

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
      !('totalCents' in body) ||
      typeof body.totalCents !== 'number'
    ) {
      throw new Error('Rejected WELCOME20 response did not contain the expected cart fields.');
    }

    expect(body.promoWarning).toBe('WELCOME20 needs a minimum spend of $200.00.');
    expect(body.discountCents).toBe(0);
    expect(body.totalCents).toBe(originalTotal);
    expect(await readCartTotalCents(request, cartId)).toBe(originalTotal);
  } finally {
    // Protects against a regression that applies the promo instead of rejecting it.
    if (promoApplied) {
      await removePromo(request, cartId);
    }
  }
});

test('PROMO-04: API applies WELCOME20 to a cart above $200', async ({ request, cartWithItems }) => {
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

  const originalTotal = await readCartTotalCents(request, cartId);
  // $199 Compact HD TV + $29 Wireless Mouse should exceed the $200 minimum.
  expect(originalTotal, 'This test needs a cart of at least $200').toBeGreaterThanOrEqual(20_000);

  let promoApplied = false;

  try {
    const response = await request.post(PROMO_ROUTE, {
      headers,
      data: { code: 'WELCOME20' },
    });
    promoApplied = response.ok();
    await expect(response, 'Applying WELCOME20 failed').toBeOK();

    const discountedTotal = await readCartTotalCents(request, cartId);
    const expectedDiscount = 2_000; // WELCOME20 takes $20 off
    expect(discountedTotal).toBe(originalTotal - expectedDiscount);
  } finally {
    if (promoApplied) {
      await removePromo(request, cartId);
    }
  }
});

test('PROMO-03: removing SAVE10 restores the original cart total', async ({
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
