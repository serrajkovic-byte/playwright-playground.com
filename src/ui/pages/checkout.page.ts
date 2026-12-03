import type { Card } from '../../data/factories';
import { expect } from '@playwright/test';
import { BasePage } from './base.page';

export class CheckoutPage extends BasePage {
  async payWith(card: Card): Promise<void> {
    const payment = this.page.frameLocator('iframe[title="Secure payment"]');    

    await expect(this.page.getByTestId('order-delivery')).toHaveText(/^\$\d/);
    const total = await this.page.getByTestId('order-total').innerText();
    await expect(payment.getByRole('button', { name: `Pay ${total}`, exact: true })).toBeVisible();     

    await payment
      .getByRole('textbox', { name: 'Card number' })
      .fill(card.number.replace(/\D/g, ''));
    await payment
      .getByRole('textbox', { name: 'Expiry date' })
      .fill(`${card.expiryMonth}/${card.expiryYear.slice(-2)}`);
    await payment.getByRole('textbox', { name: 'CVC' }).fill(card.cvv);
    await payment.getByRole('textbox', { name: 'Name on card' }).fill(card.cardholderName);
    await payment.getByRole('button', { name: 'Pay $' }).click();

    await expect(this.page.getByRole('link', { name: 'Continue shopping' })).toBeVisible({
      timeout: 60_000,
    });
  }

  async continueShopping(): Promise<void> {
    await this.page.getByRole('link', { name: 'Continue shopping' }).click();
  }
}
