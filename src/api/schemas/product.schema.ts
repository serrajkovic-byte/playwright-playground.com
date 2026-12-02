export type ProductSpec = readonly [label: string, value: string];

export type ProductReview = {
  author: string;
  rating: number;
  text: string;
};

export type ProductOptionChoice = {
  name: string;
  /** Price change in cents when this choice is selected (0 = no change). */
  priceDeltaCents: number;
};

/** Present only on products that have options, for example a screen size. */
export type ProductOption = {
  label: string;
  choices: ProductOptionChoice[];
};

/** Response of GET /api/shop/products/:slug */
export type ProductDetails = {
  slug: string;
  name: string;
  priceCents: number;
  stock: number;
  description: string;
  specs: ProductSpec[];
  reviews: ProductReview[];
  option?: ProductOption | null;
};

/** Error body, for example { "error": "Product not found" } */
export type ApiErrorBody = {
  error: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductSpec(value: unknown): value is ProductSpec {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'string'
  );
}

function isProductReview(value: unknown): value is ProductReview {
  return (
    isRecord(value) &&
    typeof value.author === 'string' &&
    typeof value.rating === 'number' &&
    typeof value.text === 'string'
  );
}

function isProductOptionChoice(value: unknown): value is ProductOptionChoice {
  return (
    isRecord(value) && typeof value.name === 'string' && typeof value.priceDeltaCents === 'number'
  );
}

function isProductOption(value: unknown): value is ProductOption {
  return (
    isRecord(value) &&
    typeof value.label === 'string' &&
    Array.isArray(value.choices) &&
    value.choices.every(isProductOptionChoice)
  );
}

export function isProductDetails(value: unknown): value is ProductDetails {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.name === 'string' &&
    typeof value.priceCents === 'number' &&
    typeof value.stock === 'number' &&
    typeof value.description === 'string' &&
    Array.isArray(value.specs) &&
    value.specs.every(isProductSpec) &&
    Array.isArray(value.reviews) &&
    value.reviews.every(isProductReview) &&
    (value.option === undefined || value.option === null || isProductOption(value.option))
  );
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return isRecord(value) && typeof value.error === 'string';
}

/** Throws if the value is not valid product details, otherwise narrows its type. */
export function assertProductDetails(value: unknown): asserts value is ProductDetails {
  if (!isProductDetails(value)) {
    throw new Error('The response is not a valid product details object.');
  }
}

/** Throws if the value is not an { error: string } body, otherwise narrows its type. */
export function assertApiErrorBody(value: unknown): asserts value is ApiErrorBody {
  if (!isApiErrorBody(value)) {
    throw new Error('The response is not a valid { error } body.');
  }
}
