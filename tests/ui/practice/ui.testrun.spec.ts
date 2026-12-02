import { createCard } from '../../../src/data/factories';
import { CheckoutPage } from '../../../src/ui/pages/checkout.page';
import { test } from '@playwright/test';

test('has title', async ({ page }) => {
  await page.goto('https://playwright-playground.com/shop');

  await page.getByRole('link', { name: 'Audio' }).click();
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Echo Bluetooth Speaker$79.' })
    .getByRole('button')
    .click();
  await page.getByRole('link', { name: 'Cart (1)' }).click();
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  const checkout = new CheckoutPage(page);
  await checkout.payWith(createCard());
  await page.getByRole('link', { name: 'Continue shopping' }).click();
});
