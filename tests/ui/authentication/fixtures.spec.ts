import { expect, test } from '../../../src/fixtures/test';

test('registered shopper sees their isolated cart in the browser', async ({
  browser,
  baseURL,
  shopperWithCart,
}) => {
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
