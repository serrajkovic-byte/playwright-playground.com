import { expect, test, type Page } from '@playwright/test';
import { createAddress, createCard, createUser, type Card } from '../../../src/data/factories';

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

test('T44: applies the valid SAVE10 promo code', async ({ page }) => {
  await addProductAndOpenCart(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('SAVE10');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(page.getByText('SAVE10').first()).toBeVisible();
  await expect(page.getByText(/10% off|discount/i).first()).toBeVisible();
});

test('T44: rejects an invalid promo code', async ({ page }) => {
  await addProductAndOpenCart(page);

  await page.getByRole('textbox', { name: /promo|coupon/i }).fill('NOT-A-REAL-PROMO-CODE');
  await page.getByRole('button', { name: /apply/i }).click();

  await expect(
    page.getByRole('alert').filter({ hasText: /promo code does not exist/i }),
  ).toBeVisible();
});

test('T44: rejects the expired SUMMER25 promo code', async ({ page }) => {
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
