import type { Locator, Page } from '@playwright/test';
import { Header } from '../components/header';
import { listItemByLinkName } from '../components/list-item';
import { BasePage } from './base.page';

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
}
