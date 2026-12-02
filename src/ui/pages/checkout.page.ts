import type { Card } from '../../data/factories';
import { BasePage } from './base.page';

export class CheckoutPage extends BasePage {
  async payWith(card: Card): Promise<void> {
    const payment = this.page.frameLocator('iframe[title="Secure payment"]');

    await payment.getByRole('textbox', { name: 'Card number' }).fill(card.number);
    await payment
      .getByRole('textbox', { name: 'Expiry date' })
      .fill(`${card.expiryMonth}/${card.expiryYear.slice(-2)}`);
    await payment.getByRole('textbox', { name: 'CVC' }).fill(card.cvv);
    await payment.getByRole('textbox', { name: 'Name on card' }).fill(card.cardholderName);
    await payment.getByRole('button', { name: 'Pay $' }).click();
  }
}
