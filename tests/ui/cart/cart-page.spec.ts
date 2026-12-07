import { Severity } from 'allure-js-commons';
import { assertCart } from '../../../src/api/schemas/cart.schema';
import { expect, test } from '../../../src/fixtures/test';
import { CartPage } from '../../../src/ui/pages/cart.page';
import { ProductPage } from '../../../src/ui/pages/product.page';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { formatUsd } from '../../../src/utils/money';

const ALLURE = { epic: 'Shop', feature: 'Cart' };
const DELIVERY = { epic: 'Shop', feature: 'Delivery' };

// Prices are in cents and come from the product API.
const COMPACT_HD_TV = { slug: 'compact-hd-tv', name: 'Compact HD TV', unitCents: 19900 };
const AURORA_OLED_TV = { slug: 'aurora-oled-tv', name: 'Aurora OLED TV', unitCents: 149900 };
const AURORA_4K_LARGE_CENTS = 89999;
const FREE_DELIVERY_THRESHOLD_CENTS = 50000;

// Every test starts as a guest. The cart of each test is created through the API (cartApi),
// so the cartApi fixture can empty it afterwards.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Cart page', () => {
  test('CART-01: a new session shows an empty cart', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const cart = new CartPage(page);

    await cart.open();

    await expect(cart.heading).toBeVisible();
    await expect(cart.lineItems).toHaveCount(0);
    await expect(cart.header.cart).toHaveText('Cart (0)');
  });

  test('CART-02: adding a product from its page creates a correct cart line', async ({
    page,
    cartApi,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });
    const cart = new CartPage(page);
    const productPage = new ProductPage(page);
    await cart.useCart(cartApi.cartId);
    await productPage.open(COMPACT_HD_TV.slug);

    await productPage.addToCart();
    await expect(productPage.header.cart).toHaveText('Cart (1)');
    await cart.open();

    await expect(cart.lineItems).toHaveCount(1);
    await expect(cart.unitPrice(COMPACT_HD_TV.name)).toHaveText(
      `${formatUsd(COMPACT_HD_TV.unitCents)} each`,
    );
    await expect(cart.quantityInput(COMPACT_HD_TV.name)).toHaveValue('1');
    await expect(cart.lineTotal(COMPACT_HD_TV.name)).toHaveText(formatUsd(COMPACT_HD_TV.unitCents));
    await expect(cart.subtotal).toHaveText(formatUsd(COMPACT_HD_TV.unitCents));
    await expect(cart.total).toHaveText(formatUsd(COMPACT_HD_TV.unitCents));

    // The shop used the prepared cart, so the API cart has the same item.
    expect(await cart.storedCartId()).toBe(cartApi.cartId);
    const apiCart: unknown = await (await cartApi.getCart()).json();
    assertCart(apiCart);
    expect(apiCart.itemCount).toBe(1);
  });

  // Unverified: the cart is expected to show the price of the chosen option, as the API does.
  test('CART-02: adding a product with an option uses the option price', async ({
    page,
    cartApi,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });
    const cart = new CartPage(page);
    const productPage = new ProductPage(page);
    await cart.useCart(cartApi.cartId);
    await productPage.open('aurora-4k-tv');
    await productPage.selectOption('65 inch');

    await productPage.addToCart();
    await expect(productPage.header.cart).toHaveText('Cart (1)');
    await cart.open();

    await expect(cart.lineItems).toHaveCount(1);
    await expect(cart.unitPrice('Aurora 4K TV')).toHaveText(
      `${formatUsd(AURORA_4K_LARGE_CENTS)} each`,
    );
    await expect(cart.subtotal).toHaveText(formatUsd(AURORA_4K_LARGE_CENTS));
  });

  test('CART-06: changing the quantity updates the line and the totals', async ({
    page,
    cartApi,
  }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    const cart = new CartPage(page);
    await cart.useCart(cartApi.cartId);
    await cart.open();
    await expect(cart.quantityInput(COMPACT_HD_TV.name)).toHaveValue('1');

    await cart.setQuantity(COMPACT_HD_TV.name, 3);

    const expected = formatUsd(COMPACT_HD_TV.unitCents * 3);
    await expect(cart.lineTotal(COMPACT_HD_TV.name)).toHaveText(expected);
    await expect(cart.subtotal).toHaveText(expected);
    await expect(cart.total).toHaveText(expected);
    await expect(cart.header.cart).toHaveText('Cart (3)');

    // The change reached the shop, not only the page.
    const apiCart: unknown = await (await cartApi.getCart()).json();
    assertCart(apiCart);
    expect(apiCart.items[0]?.quantity).toBe(3);
  });

  test('CART-07: removing a line removes it and updates the totals', async ({ page, cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    await cartApi.addItem({ slug: AURORA_OLED_TV.slug, quantity: 1 });
    const cart = new CartPage(page);
    await cart.useCart(cartApi.cartId);
    await cart.open();
    await expect(cart.lineItems).toHaveCount(2);

    await cart.remove(COMPACT_HD_TV.name);

    await expect(cart.lineItems).toHaveCount(1);
    await expect(cart.item(COMPACT_HD_TV.name)).toHaveCount(0);
    await expect(cart.subtotal).toHaveText(formatUsd(AURORA_OLED_TV.unitCents));
    await expect(cart.header.cart).toHaveText('Cart (1)');

    await cart.remove(AURORA_OLED_TV.name);

    await expect(cart.lineItems).toHaveCount(0);
    await expect(cart.header.cart).toHaveText('Cart (0)');

    const apiCart: unknown = await (await cartApi.getCart()).json();
    assertCart(apiCart);
    expect(apiCart.itemCount).toBe(0);
  });

  test('CART-09: the cart is still there after a page reload', async ({ page, cartApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const cart = new CartPage(page);
    const productPage = new ProductPage(page);
    await cart.useCart(cartApi.cartId);
    await productPage.open(COMPACT_HD_TV.slug);
    await productPage.addToCart();
    await expect(productPage.header.cart).toHaveText('Cart (1)');
    await cart.open();
    await expect(cart.lineItems).toHaveCount(1);

    await cart.reload();

    await expect(cart.lineItems).toHaveCount(1);
    await expect(cart.quantityInput(COMPACT_HD_TV.name)).toHaveValue('1');
    await expect(cart.subtotal).toHaveText(formatUsd(COMPACT_HD_TV.unitCents));
    await expect(cart.header.cart).toHaveText('Cart (1)');
  });
});

test.describe('Cart page: free delivery message', () => {
  for (const quantity of [1, 2]) {
    test(`CART-10: ${quantity} x Compact HD TV shows how much is left for free delivery`, async ({
      page,
      cartApi,
    }) => {
      await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
      await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity });
      const cart = new CartPage(page);
      await cart.useCart(cartApi.cartId);

      await cart.open();

      const remaining = FREE_DELIVERY_THRESHOLD_CENTS - COMPACT_HD_TV.unitCents * quantity;
      await expect(cart.freeDeliveryMessage).toHaveText(
        `Add ${formatUsd(remaining)} more for free standard delivery.`,
      );
    });
  }

  test('CART-10: 3 x Compact HD TV qualifies for free delivery', async ({ page, cartApi }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 3 });
    const cart = new CartPage(page);
    await cart.useCart(cartApi.cartId);

    await cart.open();

    await expect(cart.freeDeliveryMessage).toHaveText('You qualify for free standard delivery.');
  });

  test('CART-10: the message changes when the quantity reaches the threshold', async ({
    page,
    cartApi,
  }) => {
    await setAllureLabels({ ...DELIVERY, severity: Severity.CRITICAL });
    await cartApi.addItem({ slug: COMPACT_HD_TV.slug, quantity: 1 });
    const cart = new CartPage(page);
    await cart.useCart(cartApi.cartId);
    await cart.open();
    await expect(cart.freeDeliveryMessage).toContainText('more for free standard delivery');

    await cart.setQuantity(COMPACT_HD_TV.name, 3);

    await expect(cart.freeDeliveryMessage).toHaveText('You qualify for free standard delivery.');
  });
});
