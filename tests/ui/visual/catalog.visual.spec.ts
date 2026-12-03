import { expect, test } from '../../../src/fixtures/test';
import { ShopPage } from '../../../src/ui/pages/shop.page';

test(
  'shop product card matches its visual baseline',
  { tag: '@visual' },
  async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Baseline is for desktop Chromium');

    const shop = new ShopPage(page);
    await shop.open();

    const product = shop.product('Compact HD TV');
    await expect(product.root).toBeVisible();
    await expect(product.root).toHaveScreenshot('compact-hd-tv.png', {
      animations: 'disabled',
      mask: [product.price],
    });
  },
);
