export const TEST_CARDS = {
  success: '4242424242424242',
  successVisa: '4111111111111111',
  successMastercard: '5555555555554444',
  declined: '4000000000000002',
  insufficientFunds: '4000000000009995',
  expired: '4000000000000069',
  threeDS: '4000000000003220',
  providerTimeout: '4000000000000119',
  invalid: '123',
  unlisted: '4111111111111112',
} as const;

export const ORDER_DELIVERY_OPTIONS = ['standard', 'express', 'pickup'] as const;

export const ORDER_DELIVERY_PRICES_CENTS = {
  standard: 999,
  express: 1999,
  pickup: 0,
} as const;

export const PROMO_CODES = {
  welcome20: 'WELCOME20',
} as const;
