export type Address = {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
};

export function createAddress(overrides: Partial<Address> = {}): Address {
  return {
    street: '1 Test Lane',
    city: 'Warsaw',
    state: 'Mazowieckie',
    postalCode: '00-001',
    country: 'Poland',
    phone: '+48 555-0100',
    ...overrides,
  };
}
