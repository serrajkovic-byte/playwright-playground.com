import { Severity } from 'allure-js-commons';
import type { ShopApiClient } from '../../../src/api/clients/shop-api.client';
import { assertProductDetails, type ProductDetails } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test';
import { ProductPage } from '../../../src/ui/pages/product.page';
import { ShopPage } from '../../../src/ui/pages/shop.page';
import { setAllureLabels } from '../../../src/utils/allure-labels';
import { formatUsd } from '../../../src/utils/money';

const ALLURE = { epic: 'Shop', feature: 'Product page' };

// Start every test as a guest with an empty browser.
test.use({ storageState: { cookies: [], origins: [] } });

async function getDetails(shopApi: ShopApiClient, slug: string): Promise<ProductDetails> {
  const response = await shopApi.getProductBySlug(slug);
  const body: unknown = await response.json();
  assertProductDetails(body);
  return body;
}

test.describe('Product page', () => {
  test('PDP-02: an unknown product shows the not-found page', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const productPage = new ProductPage(page);

    await productPage.open('does-not-exist');

    await expect(productPage.notFoundHeading).toBeVisible();
    await expect(productPage.backToProductsLink).toHaveAttribute('href', '/shop');
    await expect(productPage.addToCartButton).toHaveCount(0);
  });

  test('PDP-02: the not-found page links back to all products', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const productPage = new ProductPage(page);
    await productPage.open('does-not-exist');

    await productPage.backToProductsLink.click();

    await expect(page).toHaveURL(/\/shop$/);
    await expect(page.getByRole('heading', { name: 'All products', level: 1 })).toBeVisible();
  });

  for (const slug of ['compact-hd-tv', 'aurora-4k-tv', 'aurora-oled-tv']) {
    test(`PDP-03: the ${slug} page shows the same data as the API`, async ({ page, shopApi }) => {
      await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });
      const product = await getDetails(shopApi, slug);
      const productPage = new ProductPage(page);

      await productPage.open(slug);

      await expect(productPage.heading).toHaveText(product.name);
      await expect(productPage.price).toHaveText(formatUsd(product.priceCents));
      await expect(productPage.description(product.description)).toBeVisible();

      for (const [label, value] of product.specs) {
        await expect(productPage.specRow(label).getByRole('cell')).toHaveText(value);
      }

      const count = product.reviews.length;
      const total = product.reviews.reduce((sum, review) => sum + review.rating, 0);
      const average = (total / count).toFixed(1);
      await expect(productPage.reviewSummary).toHaveText(
        `${average} out of 5 from ${count} review${count === 1 ? '' : 's'}`,
      );
      await expect(productPage.reviewItems).toHaveCount(count);
      for (const review of product.reviews) {
        await expect(productPage.reviewItem(review.author)).toContainText(
          `(${review.rating}/5): ${review.text}`,
        );
      }

      // Options are shown only for products that have them, and the first one is selected.
      await expect(productPage.optionGroup).toHaveCount(product.option ? 1 : 0);
      for (const [index, choice] of (product.option?.choices ?? []).entries()) {
        const radio = productPage.optionRadio(choice.name);
        await expect(radio).toBeVisible();
        await expect(radio).toBeChecked({ checked: index === 0 });
      }
    });
  }

  test('PDP-04: selecting an option marks only that option as selected', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const productPage = new ProductPage(page);
    await productPage.open('aurora-4k-tv');
    await expect(productPage.optionRadio('55 inch')).toBeChecked();

    await productPage.selectOption('65 inch');

    await expect(productPage.optionRadio('65 inch')).toBeChecked();
    await expect(productPage.optionRadio('55 inch')).not.toBeChecked();
  });

  // Unverified: this expects the price on the page to follow the chosen option, as the
  // cart does (59999 + 30000 = 89999). If the page keeps the base price, report it or
  // change the expectation.
  test('PDP-04: selecting an option updates the price', async ({ page, shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const product = await getDetails(shopApi, 'aurora-4k-tv');
    const productPage = new ProductPage(page);
    await productPage.open(product.slug);

    for (const choice of product.option?.choices ?? []) {
      await productPage.selectOption(choice.name);

      await expect(productPage.price).toHaveText(
        formatUsd(product.priceCents + choice.priceDeltaCents),
      );
    }
  });

  const cards = [
    { name: 'Aurora OLED TV', slug: 'aurora-oled-tv' },
    { name: 'Compact HD TV', slug: 'compact-hd-tv' },
    { name: 'Cinema QLED TV', slug: 'cinema-qled-tv' },
  ];

  for (const { name, slug } of cards) {
    test(`PDP-05: the ${name} card opens its product page`, async ({ page }) => {
      await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
      const shop = new ShopPage(page);
      await shop.open();

      await shop.product(name).root.getByRole('link', { name, exact: true }).click();

      await expect(page).toHaveURL(new RegExp(`/shop/product/${slug}$`));
      await expect(new ProductPage(page).heading).toHaveText(name);
    });
  }

  test('PDP-05: the Choose options link opens the product page', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });
    const shop = new ShopPage(page);
    await shop.open();

    await shop.product('Aurora 4K TV').root.getByRole('link', { name: 'Choose options' }).click();

    await expect(page).toHaveURL(/\/shop\/product\/aurora-4k-tv$/);
    await expect(new ProductPage(page).heading).toHaveText('Aurora 4K TV');
  });

  // Extra scenario, not in the shared list yet.
  test('PDP-06: a sold-out product cannot be added to the cart', async ({ page }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.MINOR });
    const shop = new ShopPage(page);
    await shop.open();
    await expect(
      shop.product('Cinema QLED TV').root.getByRole('button', { name: 'Sold out' }),
    ).toBeDisabled();

    const productPage = new ProductPage(page);
    await productPage.open('cinema-qled-tv');

    await expect(productPage.soldOutNotice).toBeVisible();
    await expect(productPage.addToCartButton).toHaveCount(0);
    await expect(productPage.quantityInput).toHaveCount(0);
  });
});
