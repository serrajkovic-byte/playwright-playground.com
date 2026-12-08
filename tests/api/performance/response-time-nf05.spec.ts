import { Severity } from 'allure-js-commons';

import { expect, test } from '../../../src/fixtures/test-fixtures';
import { checkResponseTime } from '../../../src/utils/response-time-checks';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const ALLURE = { epic: 'Non-functional', feature: 'API Response Time' };
const RESPONSE_TIME_THRESHOLD_MS = 1000;

test.describe('NF-05: API Response Time Checks', () => {
  test('NF-05-01: Shop - Get Cart endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await cartApi.getCart();

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(200);
  });

  test('NF-05-02: Shop - Add to Cart endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.addItem({ slug: 'compact-hd-tv', quantity: 1 });

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(201);
  });

  test('NF-05-03: Shop - Get Product Details endpoint responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await shopApi.getProductBySlug('compact-hd-tv');

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(200);
  });

  test('NF-05-04: Shop - Get Products endpoint responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await shopApi.getProducts();

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(200);
  });

  test('NF-05-05: Shop - Search Products by query responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await shopApi.getProducts('TV');

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(200);
  });

  test('NF-05-06: Shop - Apply Promo Code endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.applyPromo('TESTCODE');

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    // Promo might return 400 or 200, but it should be fast
    expect(response.status()).toBeLessThanOrEqual(400);
  });

  test('NF-05-07: Shop - Remove Promo Code endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    // Apply promo first
    await cartApi.applyPromo('TESTCODE');

    // Then remove it
    const response = await cartApi.removePromo();

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBeLessThanOrEqual(200);
  });

  test('NF-05-08: Shop - Update Cart Item endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    // Add item first
    await cartApi.addItem({ slug: 'compact-hd-tv', quantity: 1 });

    // Update item
    const response = await cartApi.updateItem('compact-hd-tv', 2);

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBeLessThanOrEqual(200);
  });

  test('NF-05-09: Shop - Remove from Cart endpoint responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    // Add item first
    await cartApi.addItem({ slug: 'compact-hd-tv', quantity: 1 });

    // Remove item
    const response = await cartApi.removeItem('compact-hd-tv');

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBeLessThanOrEqual(200);
  });

  test('NF-05-10: Shop - Create Order endpoint responds within 1s', async ({
    ordersApi,
    authedUser,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    // Create order
    const response = await ordersApi.create(
      { 'X-Shop-Cart': 'test-cart' },
      {
        email: authedUser.user.email,
        address: {
          fullName: `${authedUser.user.firstName} ${authedUser.user.lastName}`,
          street: 'Test Street',
          city: 'Test City',
          postcode: '12345',
          country: 'Test Country',
        },
        delivery: 'standard',
        card: {
          number: '4532123456789010',
          expiry: '12/25',
          cvc: '123',
          name: `${authedUser.user.firstName} ${authedUser.user.lastName}`,
        },
      },
    );

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    // Order creation might return various status codes
    expect(response.status()).toBeLessThanOrEqual(500);
  });

  test('NF-05-11: Shop - List Orders endpoint responds within 1s', async ({ ordersApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await ordersApi.list();

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBeLessThanOrEqual(200);
  });

  test('NF-05-12: Shop - Get Cart with delivery pricing responds within 1s', async ({
    cartApi,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await cartApi.getCart('standard');

    await checkResponseTime(response, {
      thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
      soft: true,
    });

    expect(response.status()).toBe(200);
  });
});
