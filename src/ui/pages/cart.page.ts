import type { Page } from '@playwright/test';
import { Header } from '../components/header';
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

  item(name: string) {
    return this.page
      .getByRole('list', { name: 'Cart items' })
      .getByRole('listitem')
      .filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  get subtotal() {
    return this.page.getByTestId('cart-subtotal');
  }

  get total() {
    return this.page.getByTestId('cart-total');
  }
}
