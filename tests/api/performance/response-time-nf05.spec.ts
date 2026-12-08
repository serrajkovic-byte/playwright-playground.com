import { Severity } from 'allure-js-commons';

import type { ShopOrder } from '../../../src/api/schemas/order.schema';
import { createOrderPayload } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test-fixtures';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { checkResponseTime } from '../../../src/utils/response-time-checks';
import { addCompactTv, headersFor } from '../shop/shop-test-helpers';

const ALLURE = { epic: 'Non-functional', feature: 'API Response Time' };
const THRESHOLD_MS = 1000;
const SLUG = 'compact-hd-tv';

test.describe('NF-05: API Response Time Checks', () => {
  test('NF-05-01: Get Cart responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    await checkResponseTime(() => cartApi.getCart(), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-02: Add to Cart responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => cartApi.addItem({ slug: SLUG, quantity: 1 }), {
      expectedStatus: 201,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-03: Get Product Details responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => shopApi.getProductBySlug(SLUG), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-04: List Products responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => shopApi.getProducts(), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-05: Search Products responds within 1s', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => shopApi.getProducts('TV'), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-06: Apply Promo Code responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    await expect(await cartApi.addItem({ slug: SLUG, quantity: 1 }), 'Adding TV failed').toBeOK();
    await expect(
      await cartApi.addItem({ slug: 'wireless-mouse', quantity: 1 }),
      'Adding mouse failed',
    ).toBeOK();

    await checkResponseTime(() => cartApi.applyPromo('SAVE10'), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-07: Remove Promo Code responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    await expect(await cartApi.addItem({ slug: SLUG, quantity: 1 }), 'Adding TV failed').toBeOK();
    await expect(
      await cartApi.addItem({ slug: 'wireless-mouse', quantity: 1 }),
      'Adding mouse failed',
    ).toBeOK();
    await expect(await cartApi.applyPromo('SAVE10'), 'Applying SAVE10 failed').toBeOK();

    await checkResponseTime(() => cartApi.removePromo(), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-08: Update Cart Item responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    await expect(await cartApi.addItem({ slug: SLUG, quantity: 1 }), 'Adding TV failed').toBeOK();

    await checkResponseTime(() => cartApi.updateItem(SLUG, 2), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-09: Remove from Cart responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    await expect(await cartApi.addItem({ slug: SLUG, quantity: 1 }), 'Adding TV failed').toBeOK();

    await checkResponseTime(() => cartApi.removeItem(SLUG), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-10: Create Order responds within 1s', async ({ apiShopper, ordersApi, request }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });
    const headers = headersFor(apiShopper);
    await addCompactTv(request, headers);

    let orderId: string | undefined;
    try {
      const response = await checkResponseTime(
        () =>
          ordersApi.create(
            headers,
            createOrderPayload(apiShopper.user.email, {
              fullName: `${apiShopper.user.firstName} ${apiShopper.user.lastName}`,
            }),
          ),
        { expectedStatus: 201, thresholdMs: THRESHOLD_MS },
      );
      orderId = ((await response.json()) as ShopOrder).id;
    } finally {
      if (orderId) {
        const cleanup = await ordersApi.cancel(orderId, headers);
        await expect(cleanup, 'Cancelling the NF-05 test order failed').toBeOK();
      }
    }
  });

  test('NF-05-11: List Orders responds within 1s', async ({ apiShopper, ordersApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => ordersApi.list(headersFor(apiShopper)), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });

  test('NF-05-12: Get Cart with delivery pricing responds within 1s', async ({ cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    await checkResponseTime(() => cartApi.getCart('standard'), {
      expectedStatus: 200,
      thresholdMs: THRESHOLD_MS,
    });
  });
});
