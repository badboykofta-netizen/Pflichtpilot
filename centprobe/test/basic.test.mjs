import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trim } from '../tools/fixture.mjs';
import { check } from '../tools/check.mjs';
import { round } from '../tools/rounding.mjs';
import { cents, decimal, halfUp } from '../tools/money.mjs';

const pair = JSON.parse(readFileSync(new URL('../cases/pair.json', import.meta.url)));
test('cent text preserves values above binary integer precision', () => {
  const n = '999999999999999.99';
  assert.equal(decimal(cents(n)), n);
  assert.equal(decimal(-9n), '-0.09');
});
test('reject floats, exponents, signs and fractional cents', () => {
  for (const v of [3.15, '-2.00', '1e2', '1.999', '00.10', null]) assert.throws(() => cents(v));
});
test('exact ties round up', () => assert.equal(halfUp(5n, 2n), 3n));
test('trim drops free text at every supported depth', () => {
  const input = structuredClone(pair);
  input.email = 'private';
  input.line_items[0].sku = 'private';
  input.line_items[0].tax_lines[0].title = 'private';
  assert.deepEqual(trim(input), trim(pair));
  assert.equal(input.email, 'private');
});
test('gross control is independent of unit rounding', () => {
  assert.equal(check(pair).matches, true);
  assert.equal(round(pair).rebuiltMinusComponents, '-0.01');
});
test('a bad declaration does not change recomputed totals', () => {
  const changed = { ...pair, total_price: '4.00' };
  assert.equal(check(changed).declaredMinusComponents, '0.02');
  assert.deepEqual(round(changed), round(pair));
});
test('unsupported currencies and net orders fail explicitly', () => {
  assert.throws(() => check({...pair, currency:'USD'}));
  assert.throws(() => check({...pair, taxes_included:false}));
});
test('fractional quantities fail explicitly', () => {
  const input = structuredClone(pair);
  input.line_items[0].quantity = 0.5;
  assert.throws(() => trim(input));
});
