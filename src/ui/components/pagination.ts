import type { Page } from '@playwright/test';

export class Pagination {
  constructor(private readonly page: Page) {}

  get previous() {
    return this.page.getByRole('button', { name: 'Previous', exact: true });
  }

  get next() {
    return this.page.getByRole('button', { name: 'Next', exact: true });
  }

  get status() {
    return this.page.getByText(/^Page \d+ of \d+$/);
  }
}
