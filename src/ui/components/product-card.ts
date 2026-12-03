import type { Page } from '@playwright/test';
import { listItemByLinkName } from './list-item';

export class ProductCard {
  constructor(
    private readonly page: Page,
    private readonly name: string,
  ) {}

  get root() {
    return listItemByLinkName(this.page, 'Products', this.name);
  }

  get price() {
    return this.root.locator('p');
  }

  async addToCart(): Promise<void> {
    await this.root.getByRole('button', { name: 'Add to cart' }).click();
  }
}
