export type OrderDelivery = 'standard' | 'express' | 'pickup';

export type ThreeDSResult = 'approved' | 'rejected';

export type OrderPayload = {
  email: string;
  address: {
    fullName: string;
    street: string;
    city: string;
    postcode: string;
    country: string;
  };
  delivery: OrderDelivery;
  card: {
    number: string;
    expiry: string;
    cvc: string;
    name: string;
  };
  threeDS?: ThreeDSResult;
};

export type ShopOrder = {
  id: string;
  email: string;
  status: string;
  totalCents: number;
  address?: { fullName: string };
  cardLast4?: string;
};

export type ShopOrdersResponse = {
  orders: ShopOrder[];
};

export type InboxMessage = {
  id: string;
  subject: string;
  items?: string[];
  totalCents?: number;
  receivedAt?: string;
};

export type ShopInboxResponse = {
  messages: InboxMessage[];
};
