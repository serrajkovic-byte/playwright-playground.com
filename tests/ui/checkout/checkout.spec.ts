import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
  type Response,
} from '@playwright/test';
import { createAddress, createCard, createUser, type Card } from '../../../src/data/factories';
import { dollarsToCents } from '../../../src/utils/money';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { ORDER_DELIVERY_PRICES_CENTS, TEST_CARDS } from '../../../src/utils/constants';
import type { OrderDelivery } from '../../../src/api/schemas/order.schema';
import { assertCart, type Cart } from '../../../src/api/schemas/cart.schema';

// Run guest checkout without the signed-in storage state from the browser project.
test.use({ storageState: { cookies: [], origins: [] } });

async function addProductAndOpenCart(page: Page): Promise<void> {
  await page.goto('/shop');
  await page.getByRole('link', { name: 'Audio' }).click();

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Echo Bluetooth Speaker' })
    .getByRole('button')
    .click();

  await page.getByRole('link', { name: /Cart \(\d+\)/ }).click();
}

async function openCheckout(page: Page): Promise<void> {
  await addProductAndOpenCart(page);
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
}

async function fillCheckoutDetails(page: Page): Promise<void> {
  const user = createUser();
  const address = createAddress();

  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Full name').fill(`${user.firstName} ${user.lastName}`);
  await page.getByLabel('Street address').fill(address.street);
  await page.getByLabel('City').fill(address.city);
  await page.getByLabel('Postcode').fill(address.postalCode);
  await page.getByLabel('Country').selectOption({ label: 'United States' });
}

async function payWith(page: Page, card: Card): Promise<void> {
  const payment = page.frameLocator('iframe.shop-pay-frame');
  const cardNumber = card.number.replace(/(\d{4})(?=\d)/g, '$1 ');
  const numberField = payment.locator('#number');

  await expect(numberField).toBeVisible();
  await numberField.fill(cardNumber);
  await payment.locator('#expiry').fill(`${card.expiryMonth}/${card.expiryYear.slice(-2)}`);
  await payment.locator('#cvc').fill(card.cvv);
  await payment.locator('#name').fill(card.cardholderName);
  await payment.locator('#submit').click();
}
async function readCartTotalCents(page: Page): Promise<number> {
  return dollarsToCents(await page.getByTestId('cart-total').innerText());
}

async function readPageCartId(page: Page): Promise<string> {
  const cartId = await page.evaluate(() => localStorage.getItem('qa-shop-cart'));
  if (!cartId) {
    throw new Error('The browser did not provide a cart ID.');
  }

  return cartId;
}

async function readCartFromApi(request: APIRequestContext, cartId: string): Promise<Cart> {
  const response = await request.get('/api/shop/cart', {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(response, 'Reading the checkout cart from the API failed').toBeOK();

  const body: unknown = await response.json();
  assertCart(body);
  return body;
}

async function readSummaryAmountCents(locator: Locator): Promise<number> {
  const amount = (await locator.innerText()).trim();
  if (amount === 'Free') {
    return 0;
  }

  return dollarsToCents(amount.replace(/^[−-]/, ''));
}

function formatUsd(cents: number): string {
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

async function waitForOrderPostResponse(
  page: Page,
  timeout = 15_000,
): Promise<Response | undefined> {
  try {
    return await page.waitForResponse(
      (response) => {
        const url = new URL(response.url());
        return url.pathname === '/api/shop/orders' && response.request().method() === 'POST';
      },
      { timeout },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return undefined;
    }
    throw error;
  }
}

async function cancelUnexpectedOrder(
  request: APIRequestContext,
  response: Response | undefined,
): Promise<void> {
  if (!response?.ok()) {
    return;
  }

  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null || !('id' in body) || typeof body.id !== 'string') {
    throw new Error('The created order did not return a valid order ID.');
  }

  const headers = await response.request().allHeaders();
  const cartId = headers['x-shop-cart'];
  if (!cartId) {
    throw new Error('Could not find the cart ID needed to cancel the order.');
  }

  const cleanup = await request.post(`/api/shop/orders/${encodeURIComponent(body.id)}/cancel`, {
    headers: { 'X-Shop-Cart': cartId },
  });
  await expect(cleanup, 'Cancelling the unexpected order failed').toBeOK();
}

test('PROMO-UI-05 (T44): applies the valid SAVE10 promo code', async ({ page }) => {
  await addProductAndOpenCart(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(page.getByTestId('applied-promo')).toContainText('SAVE10');
});

test('PROMO-UI-06 (T44): rejects an invalid promo code', async ({ page }) => {
  await addProductAndOpenCart(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('NOT-A-REAL-PROMO-CODE');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(
    page.getByRole('alert').filter({ hasText: /promo code does not exist/i }),
  ).toBeVisible();
});

test('PROMO-UI-07 (T44): rejects the expired SUMMER25 promo code', async ({ page }) => {
  await addProductAndOpenCart(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SUMMER25');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(page.getByText(/expired/i).first()).toBeVisible();
});

test('T46: completes guest checkout with a valid card', async ({ page, request }) => {
  let orderId: string | undefined;
  let cartId: string | undefined;

  try {
    await openCheckout(page);
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await fillCheckoutDetails(page);
    await page.getByRole('button', { name: 'Continue to payment' }).click();

    const orderResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/shop/orders' && response.request().method() === 'POST';
    });

    await payWith(page, createCard());

    const orderResponse = await orderResponsePromise;
    expect(orderResponse.status(), 'Creating the guest order failed').toBe(201);

    const body: unknown = await orderResponse.json();
    if (
      typeof body !== 'object' ||
      body === null ||
      !('id' in body) ||
      typeof body.id !== 'string'
    ) {
      throw new Error('Guest checkout did not return a valid order ID.');
    }
    const orderHeaders = await orderResponse.request().allHeaders();
    const requestCartId = orderHeaders['x-shop-cart'];

    if (!requestCartId) {
      throw new Error('Could not find the guest cart ID needed to cancel the order.');
    }

    cartId = requestCartId;
    orderId = body.id;
    await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue shopping' })).toBeVisible();
  } finally {
    if (orderId && cartId) {
      const cleanup = await request.post(`/api/shop/orders/${encodeURIComponent(orderId)}/cancel`, {
        headers: { 'X-Shop-Cart': cartId },
      });
      await expect(cleanup, 'Cancelling the guest order failed').toBeOK();
    }
  }
});

test('CHK-03: shows required-field errors for incomplete guest details', async ({ page }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Checkout',
    severity: Severity.NORMAL,
  });

  await openCheckout(page);
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();

  for (const message of [
    'Enter a valid email address.',
    'Enter your full name.',
    'Enter your street address.',
    'Enter your city.',
    'Enter your postcode.',
  ]) {
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
  }

  await expect(page.getByRole('form', { name: 'Delivery details' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Payment' })).toHaveCount(0);
});

for (const cardCase of [
  {
    name: 'declined card',
    number: TEST_CARDS.declined,
    message: /card was declined/i,
  },
  {
    name: 'insufficient funds',
    number: TEST_CARDS.insufficientFunds,
    message: /insufficient funds/i,
  },
  {
    name: 'expired card',
    number: TEST_CARDS.expired,
    message: /expired/i,
  },
]) {
  test(`CHK-04: rejects ${cardCase.name} without creating an order`, async ({ page, request }) => {
    await setAllureLabels({
      epic: 'Shop',
      feature: 'Checkout',
      severity: Severity.NORMAL,
    });

    let pendingOrderResponse: Promise<Response | undefined> | undefined;

    try {
      await openCheckout(page);
      await page.getByRole('button', { name: 'Continue as guest' }).click();
      await fillCheckoutDetails(page);
      await page.getByRole('button', { name: 'Continue to payment' }).click();

      pendingOrderResponse = waitForOrderPostResponse(page);
      await payWith(page, createCard({ number: cardCase.number }));

      const orderResponse = await pendingOrderResponse;
      expect(orderResponse?.status(), 'Rejected payment should return HTTP 402').toBe(402);
      await expect(page.getByRole('alert').filter({ hasText: cardCase.message })).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Thank you for your order!' }),
      ).not.toBeVisible();
    } finally {
      if (pendingOrderResponse) {
        await cancelUnexpectedOrder(request, await pendingOrderResponse);
      }
    }
  });
}

test('CHK-06: keeps checkout summary and payment amount in sync with delivery', async ({
  page,
  request,
}) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Checkout',
    severity: Severity.NORMAL,
  });

  await addProductAndOpenCart(page);
  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
  await page.getByRole('button', { name: /apply/i }).click();
  await expect(page.getByTestId('applied-promo')).toContainText('SAVE10');
  const cartId = await readPageCartId(page);
  const cart = await readCartFromApi(request, cartId);
  const expectedSubtotalCents = 7_900;
  const expectedDiscountCents = Math.round((expectedSubtotalCents * 10) / 100);
  expect(cart.items).toHaveLength(1);
  expect(cart.items[0]?.quantity).toBe(1);
  expect(cart.subtotalCents).toBe(expectedSubtotalCents);
  expect(cart.discountCents).toBe(expectedDiscountCents);
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await fillCheckoutDetails(page);

  const summary = page.getByRole('complementary', { name: 'Order summary' });
  const subtotal = summary.getByTestId('order-subtotal');
  const discount = summary.getByTestId('order-discount');
  const delivery = summary.getByTestId('order-delivery');
  const total = summary.getByTestId('order-total');
  const methods: { value: OrderDelivery; label: string }[] = [
    { value: 'standard', label: 'Standard delivery (3–5 days)' },
    { value: 'express', label: 'Express delivery (next day)' },
    { value: 'pickup', label: 'Pick up in store' },
  ];

  for (let index = 0; index < methods.length; index += 1) {
    const method = methods[index];
    const expectedDelivery = ORDER_DELIVERY_PRICES_CENTS[method.value];

    await page.getByRole('radio', { name: method.label }).check();
    await expect(delivery).toHaveText(
      expectedDelivery === 0 ? 'Free' : formatUsd(expectedDelivery),
    );

    const subtotalCents = await readSummaryAmountCents(subtotal);
    const discountCents = await readSummaryAmountCents(discount);
    expect(subtotalCents).toBe(cart.subtotalCents);
    expect(discountCents).toBe(cart.discountCents);
    const deliveryCents = await readSummaryAmountCents(delivery);
    const expectedTotal =
      cart.subtotalCents - cart.discountCents + ORDER_DELIVERY_PRICES_CENTS[method.value];
    expect(deliveryCents).toBe(expectedDelivery);
    await expect(total).toHaveText(formatUsd(expectedTotal));
    expect(await readSummaryAmountCents(total)).toBe(expectedTotal);

    await page.getByRole('button', { name: 'Continue to payment' }).click();

    const iframe = page.locator('iframe[title="Secure payment"]');
    const iframeSrc = await iframe.getAttribute('src');
    if (!iframeSrc) {
      throw new Error('The secure payment iframe did not provide a source URL.');
    }

    const paymentAmount = new URL(iframeSrc, page.url()).searchParams.get('amount');
    expect(paymentAmount).toBe((expectedTotal / 100).toFixed(2));

    if (index < methods.length - 1) {
      await page.getByRole('button', { name: 'Change' }).click();
      await expect(page.getByRole('form', { name: 'Delivery details' })).toBeVisible();
    }
  }
});

test('PROMO-UI-01: applies SAVE10 and updates the cart total by 10%', async ({ page }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.CRITICAL,
  });
  await addProductAndOpenCart(page);
  const originalTotal = await readCartTotalCents(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(page.getByText('SAVE10').first()).toBeVisible();

  const expectedDiscount = Math.round((originalTotal * 10) / 100);
  await expect.poll(() => readCartTotalCents(page)).toBe(originalTotal - expectedDiscount);
});

test('PROMO-UI-02: rejects an empty promo code', async ({ page }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });
  await addProductAndOpenCart(page);
  const originalTotal = await readCartTotalCents(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('');
  const applyButton = page.getByRole('button', { name: /apply/i });
  await expect(applyButton).toBeEnabled();
  await applyButton.click();
  await expect(page.getByRole('alert')).toHaveText('This promo code does not exist.');

  expect(await readCartTotalCents(page)).toBe(originalTotal);
});

test('PROMO-UI-03: rejects WELCOME20 below its $200 minimum', async ({ page, request }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });
  await addProductAndOpenCart(page);
  const cartId = await readPageCartId(page);
  const originalCart = await readCartFromApi(request, cartId);
  const originalTotal = await readCartTotalCents(page);

  expect(originalCart.subtotalCents).toBeLessThan(20_000);
  expect(originalCart.totalCents).toBe(originalTotal);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('WELCOME20');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  expect(await readCartTotalCents(page)).toBe(originalTotal);
  const cartAfterRejection = await readCartFromApi(request, cartId);
  expect(cartAfterRejection.subtotalCents).toBe(originalCart.subtotalCents);
  expect(cartAfterRejection.totalCents).toBe(originalCart.totalCents);
});

test('PROMO-UI-04: removing SAVE10 restores the original cart total', async ({ page }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Promo',
    severity: Severity.NORMAL,
  });
  await addProductAndOpenCart(page);
  const originalTotal = await readCartTotalCents(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
  await page.getByRole('button', { name: /apply/i }).click();
  await expect(page.getByText('SAVE10').first()).toBeVisible();

  await page.getByRole('button', { name: 'Remove code', exact: true }).click();

  await expect.poll(() => readCartTotalCents(page)).toBe(originalTotal);
});

test('CHK-05: approves 3-D Secure and completes guest checkout', async ({ page, request }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Checkout',
    severity: Severity.CRITICAL,
  });
  let orderId: string | undefined;
  let cartId: string | undefined;

  try {
    await openCheckout(page);
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await fillCheckoutDetails(page);
    await page.getByRole('button', { name: 'Continue to payment' }).click();
    await payWith(page, createCard({ number: '4000000000003220' }));

    const challenge = page.getByRole('dialog', { name: 'Confirm your payment' });
    await expect(challenge).toBeVisible({ timeout: 15_000 });

    const bank = challenge.getByTitle('Bank verification').contentFrame();
    await expect(bank.getByRole('button', { name: 'Approve' })).toBeVisible({
      timeout: 15_000,
    });

    const orderResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/shop/orders' && response.request().method() === 'POST';
    });

    await bank.getByRole('button', { name: 'Approve' }).click();

    const orderResponse = await orderResponsePromise;
    expect(orderResponse.status(), 'Creating the guest order failed').toBe(201);

    const body: unknown = await orderResponse.json();
    if (
      typeof body !== 'object' ||
      body === null ||
      !('id' in body) ||
      typeof body.id !== 'string'
    ) {
      throw new Error('Guest checkout did not return a valid order ID.');
    }

    const orderHeaders = await orderResponse.request().allHeaders();
    const requestCartId = orderHeaders['x-shop-cart'];
    if (!requestCartId) {
      throw new Error('Could not find the guest cart ID needed to cancel the order.');
    }

    orderId = body.id;
    cartId = requestCartId;

    await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
  } finally {
    if (orderId && cartId) {
      const cleanup = await request.post(`/api/shop/orders/${encodeURIComponent(orderId)}/cancel`, {
        headers: { 'X-Shop-Cart': cartId },
      });
      await expect(cleanup, 'Cancelling the guest order failed').toBeOK();
    }
  }
});

test('CHK-05: cancels 3-D Secure without completing checkout', async ({ page, request }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Checkout',
    severity: Severity.CRITICAL,
  });

  let pendingOrderResponse: Promise<Response | undefined> | undefined;

  try {
    await openCheckout(page);
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await fillCheckoutDetails(page);
    await page.getByRole('button', { name: 'Continue to payment' }).click();
    pendingOrderResponse = waitForOrderPostResponse(page);
    await payWith(page, createCard({ number: '4000000000003220' }));

    const challenge = page.getByRole('dialog', { name: 'Confirm your payment' });
    await expect(challenge).toBeVisible({ timeout: 15_000 });

    await challenge.press('Escape');

    await expect(
      page.getByText('The payment was not confirmed. Please try again.', { exact: true }),
    ).toBeVisible();
    await expect(challenge).not.toBeVisible();

    const orderResponse = await pendingOrderResponse;
    expect(orderResponse?.ok() ?? false).toBe(false);
    await expect(
      page.getByRole('heading', { name: 'Thank you for your order!' }),
    ).not.toBeVisible();
  } finally {
    if (pendingOrderResponse) {
      await cancelUnexpectedOrder(request, await pendingOrderResponse);
    }
  }
});

test('CHK-05: rejects 3-D Secure without completing checkout', async ({ page, request }) => {
  await setAllureLabels({
    epic: 'Shop',
    feature: 'Checkout',
    severity: Severity.CRITICAL,
  });

  let pendingOrderResponse: Promise<Response | undefined> | undefined;

  try {
    await openCheckout(page);
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await fillCheckoutDetails(page);
    await page.getByRole('button', { name: 'Continue to payment' }).click();
    pendingOrderResponse = waitForOrderPostResponse(page);
    await payWith(page, createCard({ number: '4000000000003220' }));

    const challenge = page.getByRole('dialog', { name: 'Confirm your payment' });
    await expect(challenge).toBeVisible({ timeout: 15_000 });

    const bank = challenge.getByTitle('Bank verification').contentFrame();
    const rejectButton = bank.getByRole('button', { name: 'Reject' });
    await expect(rejectButton).toBeVisible({ timeout: 15_000 });

    await rejectButton.click();

    await expect(page.getByText('Your bank rejected the payment.', { exact: true })).toBeVisible();
    const orderResponse = await pendingOrderResponse;
    expect(orderResponse?.ok() ?? false).toBe(false);
    await expect(
      page.getByRole('heading', { name: 'Thank you for your order!' }),
    ).not.toBeVisible();
  } finally {
    if (pendingOrderResponse) {
      await cancelUnexpectedOrder(request, await pendingOrderResponse);
    }
  }
});
