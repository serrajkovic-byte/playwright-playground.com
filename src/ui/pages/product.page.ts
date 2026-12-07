import type { Locator, Page } from '@playwright/test';
import { Header } from '../components/header';
import { BasePage } from './base.page';

/** The product details page: /shop/product/:slug */
export class ProductPage extends BasePage {
  readonly header: Header;

  constructor(page: Page) {
    super(page);
    this.header = new Header(page);
  }

  async open(slug: string): Promise<void> {
    await this.goto(`/shop/product/${encodeURIComponent(slug)}`);
  }

  private get main(): Locator {
    return this.page.getByRole('main');
  }

  get heading(): Locator {
    return this.main.getByRole('heading', { level: 1 });
  }

  get price(): Locator {
    return this.main.getByText(/^\$[\d,]+\.\d{2}$/);
  }

  get inStockNotice(): Locator {
    return this.main.getByText('In stock', { exact: true });
  }

  get soldOutNotice(): Locator {
    return this.main.getByText('Sold out', { exact: true });
  }

  get quantityInput(): Locator {
    return this.main.getByRole('spinbutton', { name: 'Quantity' });
  }

  get addToCartButton(): Locator {
    return this.main.getByRole('button', { name: 'Add to cart' });
  }

  get optionGroup(): Locator {
    return this.main.getByRole('group');
  }

  get notFoundHeading(): Locator {
    return this.main.getByRole('heading', { name: 'Product not found' });
  }

  get backToProductsLink(): Locator {
    return this.main.getByRole('link', { name: 'Back to all products' });
  }

  private get reviews(): Locator {
    return this.main.getByRole('region', { name: 'Reviews' });
  }

  get reviewSummary(): Locator {
    return this.reviews.getByText(/out of 5 from/);
  }

  get reviewItems(): Locator {
    return this.reviews.getByRole('list', { name: 'Customer reviews' }).getByRole('listitem');
  }

  /** The paragraph that shows the product description. */
  description(text: string): Locator {
    return this.main.getByText(text, { exact: true });
  }

  /** The row of the specifications table with this label, for example "Panel". */
  specRow(label: string): Locator {
    return this.main
      .getByRole('region', { name: 'Specifications' })
      .getByRole('row')
      .filter({ has: this.page.getByRole('rowheader', { name: label, exact: true }) });
  }

  /** The review of this author. */
  reviewItem(author: string): Locator {
    return this.reviewItems.filter({ hasText: author });
  }

  /** The radio button of an option choice, for example "65 inch". */
  optionRadio(choice: string): Locator {
    return this.optionGroup.getByRole('radio', { name: choice, exact: true });
  }

  async selectOption(choice: string): Promise<void> {
    await this.optionRadio(choice).check();
  }

  async addToCart(quantity?: number): Promise<void> {
    if (quantity !== undefined) {
      await this.quantityInput.fill(String(quantity));
    }
    await this.addToCartButton.click();
  }
}
