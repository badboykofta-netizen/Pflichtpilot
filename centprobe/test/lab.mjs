import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { bracket, solve } from '../tools/solve.mjs';
import { shrink } from '../tools/shrink.mjs';
import { round } from '../tools/rounding.mjs';
import { check } from '../tools/check.mjs';
import { decimal } from '../tools/money.mjs';
const load = name => JSON.parse(readFileSync(new URL('../cases/' + name + '.json', import.meta.url)));
test('3.98 lies between two adjacent totals', () => {
  const g = solve(load('pair')).groups[0];
  assert.equal(g.exact, false);
  assert.deepEqual(g.choices.map(c => c.gross), ['3.97','3.99']);
});
test('mixed fixture has exact alternatives for both groups', () => {
  const report = solve(load('mixed'));
  assert.ok(report.matches);
  assert.deepEqual(report.groups.map(g => g.choices[0].net), ['247.65', '37.29']);
});
test('independent forward table checks every gross cent from 0 to 100.00', () => {
  for (const pct of [0,7,19]) {
    const table = new Map();
    for (let net = 0; net <= 10000; net++) {
      const gross = net + Math.floor((net * pct + 50) / 100);
      table.set(gross, net);
    }
    for (let g = 0; g <= 10000; g++) {
      const r = bracket(BigInt(g), BigInt(pct));
      assert.equal(r.exact, table.has(g));
      if (r.exact) assert.equal(r.choices[0].net, decimal(BigInt(table.get(g))));
      else assert.deepEqual(r.choices.map(c=>c.delta), ['-0.01','0.01']);
    }
  }
});
test('reject negative targets and unsupported rates', () => {
  assert.throws(() => bracket(-1n,7n));
  assert.throws(() => bracket(100n,18n));
});
test('shrinking preserves signed drift and replaces the inconsistent header', () => {
  const before = load('mixed');
  const after = shrink(before);
  assert.equal(check(after).matches, true);
  assert.equal(after.line_items.length, 1);
  assert.equal(round(after).rebuiltMinusComponents, round(before).rebuiltMinusComponents);
  assert.deepEqual(shrink(after), after);
  assert.equal(before.total_price, '432.30');
});
test('shrinking stops when there is no rounding issue', () => {
  const o = load('pair');
  o.line_items[0].tax_lines[0].rate = 0;
  assert.throws(() => shrink(o), /NO_DRIFT/);
});
test('negative rounded nets are never silently clamped', () => {
  const o = load('pair');
  Object.assign(o.line_items[0], {quantity:7,price:'0.04',discount_allocations:[{amount:'0.28'}]});
  assert.equal(check(o).components, '0.00');
  assert.throws(() => round(o), /NEGATIVE_ROUNDED_NET/);
});
function cli(mode, input) {
  return spawnSync(process.execPath, ['cli.mjs',mode,'-'], {
    input, encoding:'utf8', cwd:new URL('../',import.meta.url)
  });
}
test('exit codes are deterministic and errors do not print raw data', () => {
  assert.equal(cli('check',JSON.stringify(load('pair'))).status, 0);
  assert.equal(cli('round',JSON.stringify(load('pair'))).status, 1);
  const invalid = cli('trim','{"email":"sensitive@example.test"');
  assert.equal(invalid.status, 2);
  assert.doesNotMatch(invalid.stderr, /sensitive/);
  assert.equal(cli('constructor','{}').status, 2);
});
test('CLI pipes reduced input to the group solver', () => {
  const reduced = cli('shrink',JSON.stringify(load('mixed')));
  assert.equal(reduced.status, 0);
  assert.equal(cli('solve',reduced.stdout).status, 0);
});
