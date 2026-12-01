import { expect, test } from '../../src/fixtures/test';
import { CartPage } from '../../src/ui/pages/cart.page';
import { ShopPage } from '../../src/ui/pages/shop.page';
import { dollarsToCents } from '../../src/utils/money';

test('catalog pagination navigates between pages', async ({ page }) => {
  const shop = new ShopPage(page);
  await shop.open();

  await expect(shop.product('Compact HD TV').root).toBeVisible();
  await expect(shop.pagination.status).toHaveText(/Page 1 of \d+/);
  await expect(shop.pagination.previous).toBeDisabled();
  await shop.pagination.next.click();
  await expect(shop.pagination.status).toHaveText(/Page 2 of \d+/);
  await expect(shop.product('Compact HD TV').root).toHaveCount(0);
  await shop.pagination.previous.click();
  await expect(shop.pagination.status).toHaveText(/Page 1 of \d+/);
  await expect(shop.product('Compact HD TV').root).toBeVisible();
});

test('catalog product and cart share the header and show the correct subtotal', async ({
  browser,
  baseURL,
  cartWithItems,
}) => {
  const context = await browser.newContext({ baseURL, storageState: cartWithItems.storageState });
  try {
    const page = await context.newPage();
    const shop = new ShopPage(page);
    const cart = new CartPage(page);
    const product = shop.product('Compact HD TV');
    await shop.open();

    await expect(shop.header.cart).toHaveText('Cart (1)');
    await expect(product.price).toBeVisible();
    const unitPrice = dollarsToCents(await product.price.innerText());
    await product.addToCart();
    await expect(shop.header.cart).toHaveText('Cart (2)');
    await shop.header.openCart();

    await expect(cart.header.cart).toHaveText('Cart (2)');
    await expect(cart.item('Compact HD TV').getByRole('spinbutton')).toHaveValue('2');
    await expect(cart.subtotal).toBeVisible();
    expect(dollarsToCents(await cart.subtotal.innerText())).toBe(unitPrice * 2);
    expect(dollarsToCents(await cart.total.innerText())).toBe(unitPrice * 2);
  } finally {
    await context.close();
  }
});
