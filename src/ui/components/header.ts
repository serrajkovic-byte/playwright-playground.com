import type { Page } from '@playwright/test';

export class Header {
  constructor(private readonly page: Page) {}

  get cart() {
    return this.page.getByRole('banner').getByRole('link', { name: /^Cart \(\d+\)$/ });
  }

  async openCart(): Promise<void> {
    await this.cart.click();
  }
}
