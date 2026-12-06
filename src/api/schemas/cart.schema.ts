export type CartItem = {
  /** Line id, used in PATCH and DELETE /api/shop/cart/items/:id. Option lines look like "aurora-4k-tv--65-inch". */
  id: string;
  slug: string;
  name: string;
  image: string;
  quantity: number;
  stock: number;
  unitCents: number;
  lineCents: number;
  /** Only present on lines of products with options, for example "65 inch". */
  option?: string;
  /** Only present on lines of products with options, for example "Screen size". */
  optionLabel?: string;
};

/** Response of GET /api/shop/cart and POST /api/shop/cart/items */
export type Cart = {
  id: string;
  items: CartItem[];
  itemCount: number;
  promo?: string;
  subtotalCents: number;
  discountCents: number;
  deliveryCents: number;
  totalCents: number;
  freeDeliveryRemainingCents: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCartItem(value: unknown): value is CartItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.image === 'string' &&
    typeof value.quantity === 'number' &&
    typeof value.stock === 'number' &&
    typeof value.unitCents === 'number' &&
    typeof value.lineCents === 'number' &&
    (value.option === undefined || typeof value.option === 'string') &&
    (value.optionLabel === undefined || typeof value.optionLabel === 'string')
  );
}

export function isCart(value: unknown): value is Cart {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Array.isArray(value.items) &&
    value.items.every(isCartItem) &&
    typeof value.itemCount === 'number' &&
    (value.promo === undefined || typeof value.promo === 'string') &&
    typeof value.subtotalCents === 'number' &&
    typeof value.discountCents === 'number' &&
    typeof value.deliveryCents === 'number' &&
    typeof value.totalCents === 'number' &&
    typeof value.freeDeliveryRemainingCents === 'number'
  );
}

/** Throws if the value is not a valid cart, otherwise narrows its type. */
export function assertCart(value: unknown): asserts value is Cart {
  if (!isCart(value)) {
    throw new Error('The response is not a valid cart object.');
  }
}
