import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trim } from '../tools/fixture.mjs';
import { check } from '../tools/check.mjs';
import { round } from '../tools/rounding.mjs';

const load = () => JSON.parse(readFileSync(new URL('../cases/mixed.json', import.meta.url)));
test('mixed fixture includes shipping and all allocations exactly once', () => {
  const r = check(load());
  assert.deepEqual([r.declared, r.products, r.discounts, r.shipping, r.components,
    r.declaredMinusComponents], ['432.30', '339.70', '10.00', '4.90', '334.60', '97.70']);
  assert.equal(r.matches, false);
});
test('reconstruction has a separate two-cent delta', () => {
  const r = round(load());
  assert.equal(r.rebuilt, '334.62');
  assert.equal(r.rebuiltMinusComponents, '0.02');
  assert.deepEqual(r.rates.map(g => g.percent), [19, 7]);
  assert.equal(r.matches, false);
});
test('correcting a header does not fix a rounding difference', () => {
  const o = load();
  o.total_price = '334.60';
  assert.equal(check(o).matches, true);
  assert.equal(round(o).matches, false);
});
test('shipping discounts and split allocations reduce the total', () => {
  const o = load();
  o.shipping_lines[0].discount_allocations = [{amount:'1.30'}, {amount:'0.20'}];
  assert.equal(check(o).components, '333.10');
});
test('free shipping may be represented explicitly', () => {
  const o = load();
  o.shipping_lines[0].price = '0.00';
  assert.equal(check(o).components, '329.70');
});
test('projection is idempotent and removes nested names, identifiers and free text', () => {
  const o = load();
  o.billing_address = { name:'private' };
  o.line_items[0].discount_allocations[0].code = 'private';
  o.shipping_lines[0].title = 'private';
  o.line_items[0].tax_lines[0].price = 'private';
  o.line_items[0].id = 'private';
  o.note_attributes = [{name:'private',value:'private'}];
  const clean = trim(o);
  assert.deepEqual(trim(clean), clean);
  assert.ok(!JSON.stringify(clean).includes('private'));
  assert.deepEqual(check(clean), check(o));
  assert.deepEqual(round(clean), round(o));
});
test('reject refunds, tips and extra charges', () => {
  for (const adjustment of [{refunds:[{}]}, {duties:[{}]}, {total_tip_received:'0.12'},
    {financial_status:'partially_refunded'}]) assert.throws(() => trim({...load(),...adjustment}));
});
test('reject missing, stacked or unsupported tax rates', () => {
  for (const list of [[], [{rate:0.05}], [{rate:0},{rate:0.07}], [{rate:'0.19'}]]) {
    const o = load();
    o.line_items[0].tax_lines = list;
    assert.throws(() => trim(o), /INVALID_RATE/);
  }
});
test('invalid shipping quantities and excess discounts fail', () => {
  const o = load();
  o.shipping_lines[0].quantity = 2;
  assert.throws(() => trim(o), /SHIPPING_QUANTITY/);
  delete o.shipping_lines[0].quantity;
  o.shipping_lines[0].discount_allocations = [{amount:'4.91'}];
  assert.throws(() => trim(o), /EXCESS_DISCOUNT/);
});
test('zero rate preserves the exact product total', () => {
  const o = load();
  for (const row of [...o.line_items,...o.shipping_lines]) row.tax_lines = [{rate:0}];
  assert.equal(round(o).rebuilt, '334.60');
});
test('one group tax is rounded only after summing line nets', () => {
  const o = load();
  o.shipping_lines = [];
  o.line_items = [1,2].map(() => ({price:'0.02', quantity:1, tax_lines:[{rate:0.19}]}));
  assert.equal(round(o).rebuilt, '0.05');
});
