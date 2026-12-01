import { expect, test } from '@playwright/test';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../src/utils/allure-labels';

test('shop page displays the Audio category', { tag: '@smoke' }, async ({ page }) => {
  await setAllureLabels({ epic: 'Shop', feature: 'Catalog', severity: Severity.CRITICAL });
  await page.goto('/shop');

  await expect(page.getByRole('link', { name: 'Audio' })).toBeVisible();
});
