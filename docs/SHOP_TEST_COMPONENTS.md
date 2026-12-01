# Shared shop test components

These are Playwright helpers for interacting with the existing website, **not website UI components**. The shop application's source code is not part of this repository.

- `Header` exposes the cart link and navigation on both `ShopPage` and `CartPage`.
- `ProductCard` locates a catalog product by its exact name and provides its price and add-to-cart action.
- `Pagination` exposes the catalog's previous and next buttons and current page status.
- `dollarsToCents` converts a non-negative USD string to integer cents, rounding half up. It rejects invalid or unsafe amounts.

## Usage

For example, in a Playwright test:

```typescript
const shop = new ShopPage(page);
await shop.open();
await shop.product('Compact HD TV').addToCart();
await shop.header.openCart();
```

Import `ShopPage` from `src/ui/pages/shop.page` using a path relative to the test file. See [shop-components.spec.ts](../tests/ui/shop-components.spec.ts) for pagination and cart examples, including the isolated cart fixture and cleanup.

After completing the [setup](../README.md#requirements-and-setup), run the focused tests from the repository root:

```powershell
npx playwright test money.spec.ts --project=api
npx playwright test shop-components.spec.ts --project=chromium
```

The UI project runs the authentication setup first and needs access to the configured shop. To test other configured browsers, replace `chromium` with `firefox`, `webkit`, or `mobile`.

## Website implementation

To implement the task in the website itself, obtain the shop application's source code, create reusable header, product-card, and pagination UI components, and use them on the catalog and cart pages where applicable. Add money calculations using integer minor units with an explicitly defined rounding rule, then test the application components and displayed totals. These Playwright helpers alone do not complete that website implementation.
