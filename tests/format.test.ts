import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCurrency, formatOrderDate, generateReceiptNumber } from '../src/utils/format';

test('formats finite and invalid currency values', () => {
  assert.equal(formatCurrency(12.5), 'ZMW 12.50');
  assert.equal(formatCurrency(Number.NaN), 'ZMW 0.00');
});

test('handles invalid order dates', () => {
  assert.equal(formatOrderDate('not-a-date'), 'not-a-date');
});

test('generates receipt numbers with the expected prefix', () => {
  assert.match(generateReceiptNumber(), /^ST-\d{8}-\d{4}$/);
});
