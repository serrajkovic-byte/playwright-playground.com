import type { Locator, Page } from '@playwright/test';
import { Header } from '../components/header';
import { listItemByLinkName } from '../components/list-item';
import { BasePage } from './base.page';

/** The shop keeps the cart id in localStorage under this key. */
export const CART_STORAGE_KEY = 'qa-shop-cart';

export class CartPage extends BasePage {
  readonly header: Header;

  constructor(page: Page) {
    super(page);
    this.header = new Header(page);
  }

  async open(): Promise<void> {
    await this.goto('/shop/cart');
  }

  item(name: string): Locator {
    return listItemByLinkName(this.page, 'Cart items', name);
  }

  get subtotal() {
    return this.page.getByTestId('cart-subtotal');
  }

  get total() {
    return this.page.getByTestId('cart-total');
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Your cart' });
  }

  /** Every line of the cart. */
  get lineItems(): Locator {
    return this.page.getByRole('list', { name: 'Cart items' }).getByRole('listitem');
  }

  get freeDeliveryMessage(): Locator {
    return this.page
      .getByRole('complementary', { name: 'Order summary' })
      .getByText(/free standard delivery/);
  }

  unitPrice(productName: string): Locator {
    return this.item(productName).getByText(/ each$/);
  }

  quantityInput(productName: string): Locator {
    return this.item(productName).getByRole('spinbutton');
  }

  lineTotal(productName: string): Locator {
    return this.item(productName).getByRole('strong');
  }

  removeButton(productName: string): Locator {
    return this.item(productName).getByRole('button', { name: `Remove ${productName}` });
  }

  async setQuantity(productName: string, quantity: number): Promise<void> {
    const input = this.quantityInput(productName);
    await input.fill(String(quantity));
    await input.press('Tab');
  }

  async remove(productName: string): Promise<void> {
    await this.removeButton(productName).click();
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  /**
   * Makes the browser use an existing cart, for example one prepared through the API.
   * It opens the shop first, because localStorage belongs to the site's origin.
   */
  async useCart(cartId: string): Promise<void> {
    await this.goto('/shop');
    await this.page.evaluate(({ key, value }) => window.localStorage.setItem(key, value), {
      key: CART_STORAGE_KEY,
      value: cartId,
    });
  }

  /** The cart id that the shop currently keeps in the browser. */
  async storedCartId(): Promise<string | null> {
    return this.page.evaluate((key) => window.localStorage.getItem(key), CART_STORAGE_KEY);
  }
}
