// Verify and replay the two pure functions from one reviewed Pflichtpilot revision.
// No package installation, network requests or access to a live shop.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import { check } from '../tools/check.mjs';
import { round } from '../tools/rounding.mjs';
import { trim } from '../tools/fixture.mjs';

const root = process.argv[2] ?? '..';
const pins = {
  'app/lib/b2b.ts': 'ef8838b4b817b57e33a50719c470bed6a04da44d7bb5e2774cd8724642ad4d36',
  'app/lib/einvoice/build.ts': 'd56a76d3f1fc86dbf01864df7a99d3b64532b157edf5e7ef963e670d2927c87d',
  'tests/fixtures/order-b2b-de.json': '7fcadcf6feb037e40d4f7a5590100e2fc678c62a6941f72234454076278a7fb0',
  'tests/fixtures/seller.json': '6e23fced3ce089b5f1f483d2dce40e9107fe070e1b005b59c745f4c517b0c5cc'
};
const files = {};
for (const [file, hash] of Object.entries(pins)) {
  let text = readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
  // The integration branch removed a redundant escape in the last position
  // of a character class. Restore that one byte before checking the original pin.
  if (file === 'app/lib/b2b.ts') {
    text = text.replace(String.raw`/[\s.-]/g`, String.raw`/[\s.\-]/g`);
  }
  if (createHash('sha256').update(text).digest('hex') !== hash) {
    throw Error('Unexpected file contents. Use Pflichtpilot revision 4dec73a. Stopped before import.');
  }
  files[file] = text;
}
// Native Node strips types. The sole relative import points to the pinned B2B module.
const url = source => 'data:text/javascript;base64,' +
  Buffer.from(stripTypeScriptTypes(source)).toString('base64');
const b2b = url(files['app/lib/b2b.ts']);
const builder = url(files['app/lib/einvoice/build.ts'].replace('from "../b2b"', 'from "' + b2b + '"'));
const { detectB2B } = await import(b2b);
const { buildInvoice } = await import(builder);
const seller = JSON.parse(files['tests/fixtures/seller.json']);
const original = JSON.parse(files['tests/fixtures/order-b2b-de.json']);
const load = name => JSON.parse(readFileSync(new URL('../cases/' + name + '.json', import.meta.url)));
assert.deepEqual(trim(original), load('mixed'));
const pair = { ...original, ...load('pair'), shipping_lines: [] };
pair.line_items[0].title = 'Synthetic pair';
pair.line_items[0].id = 1;
const records = [];
for (const [name, order] of [['mixed', original], ['pair', pair]]) {
  const meta = { number:'TEST-001', issueDate:'2026-12-15' };
  const totals = buildInvoice(order, seller, detectB2B(order), meta).totals;
  const calculated = totals.gross.toFixed(2);
  assert.equal(calculated, round(order).rebuilt);
  assert.equal(calculated, name === 'mixed' ? '334.62' : '3.97');
  records.push({ name, declared: order.total_price, components:check(order).components,
    builder:calculated });
}
console.log(JSON.stringify({ revision:'4dec73aa87a5ffcd80adae4757cbbca75cf72aa8', records }, null, 2));
