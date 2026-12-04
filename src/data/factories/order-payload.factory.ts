import { createAddress } from './address.factory';
import { createCard } from './card.factory';
import { TEST_CARDS } from '../../utils/constants';
import type { OrderDelivery, OrderPayload, ThreeDSResult } from '../../api/schemas/order.schema';

type OrderPayloadOptions = {
  cardNumber?: string;
  delivery?: OrderDelivery;
  fullName?: string;
  threeDS?: ThreeDSResult;
};

export function createOrderPayload(email: string, options: OrderPayloadOptions = {}): OrderPayload {
  const fullName = options.fullName ?? 'QA Automation';
  const address = createAddress();
  const card = createCard({
    cardholderName: fullName,
    number: options.cardNumber ?? TEST_CARDS.success,
  });

  return {
    email,
    address: {
      fullName,
      street: address.street,
      city: address.city,
      postcode: address.postalCode,
      country: address.country,
    },
    delivery: options.delivery ?? 'standard',
    card: {
      number: card.number,
      expiry: `${card.expiryMonth}/${card.expiryYear.slice(-2)}`,
      cvc: card.cvv,
      name: card.cardholderName,
    },
    ...(options.threeDS ? { threeDS: options.threeDS } : {}),
  };
}
