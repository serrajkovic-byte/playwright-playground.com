import type { Page } from '@playwright/test';
import { Header } from '../components/header';
import { Pagination } from '../components/pagination';
import { ProductCard } from '../components/product-card';
import { BasePage } from './base.page';

export class ShopPage extends BasePage {
  readonly header: Header;
  readonly pagination: Pagination;

  constructor(page: Page) {
    super(page);
    this.header = new Header(page);
    this.pagination = new Pagination(page);
  }

  async open(): Promise<void> {
    await this.goto('/shop');
  }

  product(name: string): ProductCard {
    return new ProductCard(this.page, name);
  }
}
