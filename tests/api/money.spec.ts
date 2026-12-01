import { expect, test } from '@playwright/test';
import { dollarsToCents } from '../../src/utils/money';

test('converts displayed dollar amounts and rounds half up without floating-point errors', () => {
  expect(dollarsToCents('$1,499.00')).toBe(149900);
  expect(dollarsToCents('1.0049')).toBe(100);
  expect(dollarsToCents('1.005')).toBe(101);
  expect(dollarsToCents('0.999')).toBe(100);
});

test('rejects invalid and unsafe amounts', () => {
  expect(() => dollarsToCents('$1,23.45')).toThrow('Invalid USD amount.');
  expect(() => dollarsToCents('-1.00')).toThrow('Invalid USD amount.');
  expect(() => dollarsToCents('90071992547409.92')).toThrow(
    'USD amount exceeds the safe integer range.',
  );
});
