import type { Page } from '@playwright/test';

export class ProductCard {
  constructor(
    private readonly page: Page,
    private readonly name: string,
  ) {}

  get root() {
    return this.page
      .getByRole('list', { name: 'Products' })
      .getByRole('listitem')
      .filter({ has: this.page.getByRole('link', { name: this.name, exact: true }) });
  }

  get price() {
    return this.root.locator('p');
  }

  async addToCart(): Promise<void> {
    await this.root.getByRole('button', { name: 'Add to cart' }).click();
  }
}
