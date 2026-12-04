import { Severity } from 'allure-js-commons';

import { assertApiErrorBody, assertProductDetails } from '../../../src/api/schemas/product.schema';
import { expect, test } from '../../../src/fixtures/test-fixtures';
import { setAllureLabels } from '../../../src/utils/allure-labels';

const ALLURE = { epic: 'Shop', feature: 'Product details' };

const PRODUCT_SLUGS = [
  'aurora-4k-tv',
  'aurora-oled-tv',
  'compact-hd-tv',
  'cinema-qled-tv',
  'nimbus-14-laptop',
];

test.describe('Product details API', () => {
  test('PDP-01: returns the full details of an existing product', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await shopApi.getProductBySlug('aurora-oled-tv');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');

    const body: unknown = await response.json();
    assertProductDetails(body);

    expect(body.slug).toBe('aurora-oled-tv');
    expect(body.name).toBe('Aurora OLED TV');
    expect(body.priceCents).toBe(149900);
    // Stock can change on the shared demo site, so only check its shape.
    expect(Number.isInteger(body.stock)).toBe(true);
    expect(body.stock).toBeGreaterThanOrEqual(0);
    expect(body.description).toBe('Perfect blacks and rich colour in a 65 inch OLED panel.');

    expect(body.specs).toContainEqual(['Resolution', expect.stringMatching(/3840\s*×\s*2160/)]);
    expect(body.specs).toContainEqual(['Panel', 'OLED']);
    expect(body.specs).toContainEqual(['Screen size', '65 inch']);

    expect(body.reviews.length).toBeGreaterThan(0);
    expect(body.reviews).toContainEqual(
      expect.objectContaining({
        author: 'Priya',
        rating: 5,
        text: 'The best screen I have owned.',
      }),
    );

    // This product has no options.
    expect(body.option ?? null).toBeNull();
  });

  test('PDP-01: returns the options of a product that has options', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await shopApi.getProductBySlug('aurora-4k-tv');

    expect(response.status()).toBe(200);
    const body: unknown = await response.json();
    assertProductDetails(body);

    expect(body.name).toBe('Aurora 4K TV');
    expect(body.priceCents).toBe(59999);
    expect(body.option).toEqual({
      label: 'Screen size',
      choices: [
        { name: '55 inch', priceDeltaCents: 0 },
        { name: '65 inch', priceDeltaCents: 30000 },
      ],
    });

    const authors = body.reviews.map((review) => review.author);
    expect(authors).toEqual(expect.arrayContaining(['Marta', 'Tom']));
  });

  test('PDP-01: a sold-out product is still returned, with stock 0', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

    const response = await shopApi.getProductBySlug('cinema-qled-tv');

    expect(response.status()).toBe(200);
    const body: unknown = await response.json();
    assertProductDetails(body);

    expect(body.stock).toBe(0);
  });

  for (const slug of PRODUCT_SLUGS) {
    test(`PDP-01: ${slug} returns a valid product`, async ({ shopApi }) => {
      await setAllureLabels({ ...ALLURE, severity: Severity.CRITICAL });

      const response = await shopApi.getProductBySlug(slug);

      expect(response.status()).toBe(200);
      const body: unknown = await response.json();
      assertProductDetails(body);

      expect(body.slug).toBe(slug);
    });
  }

  test('PDP-02: returns not found for an unknown slug', async ({ shopApi }) => {
    await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

    const response = await shopApi.getProductBySlug('does-not-exist');

    expect(response.status()).toBe(404);

    const body: unknown = await response.json();
    assertApiErrorBody(body);
    expect(body.error).toBe('Product not found');
  });
});
