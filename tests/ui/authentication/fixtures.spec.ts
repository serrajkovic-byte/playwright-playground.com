import { expect, test } from '../../../src/fixtures/test';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test('registered shopper sees their isolated cart in the browser', async ({
  browser,
  baseURL,
  shopperWithCart,
}) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Authenticated shopper fixtures',
    severity: Severity.NORMAL,
  });

  const context = await browser.newContext({ baseURL, storageState: shopperWithCart.storageState });
  try {
    const page = await context.newPage();
    await page.goto('/shop');

    await expect(
      page.getByText(`Hi, ${shopperWithCart.user.firstName}`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cart (1)', exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});
