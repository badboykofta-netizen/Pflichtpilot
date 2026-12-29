import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { check } from '../tools/check.mjs';
import { round } from '../tools/rounding.mjs';
import { solve } from '../tools/solve.mjs';
import { decimal } from '../tools/money.mjs';
import assert from 'node:assert/strict';

const flag = process.argv[2] ?? '0';
const offset = flag === '--daily' ? Math.floor(Date.now() / 86400000) % 10000 : Number(flag);
if (!Number.isInteger(offset) || offset < 0 || offset > 10000) throw Error('Offset must be 0..10000');
const results = { offset, cases: 0, drift: 0, resolvableDrift: 0, unreachable: 0, examples: {} };
const eur = n => decimal(BigInt(n));
for (const rate of [0, 7, 19]) {
  for (let price = offset + 1; price <= offset + 250; price++) {
    for (let quantity = 1; quantity <= 8; quantity++) {
      for (const discount of [0, 1]) {
        const gross = price * quantity - discount;
        const order = { currency:'EUR', taxes_included:true, total_price:eur(gross),
          line_items:[{quantity, price:eur(price), tax_lines:[{rate: rate/100}],
            discount_allocations: discount ? [{amount:eur(discount)}] : []}] };
        const control = check(order);
        const estimate = round(order);
        const inversion = solve(order);
        assert.equal(control.matches, true);
        // Independent, bounded integer arithmetic for this synthetic grid only.
        const unit = Math.floor((200 * price + 100 + rate) / (200 + 2 * rate));
        const net = unit * quantity - discount;
        const total = net + Math.floor((net * rate + 50) / 100);
        assert.equal(estimate.rebuilt, eur(total));
        const origin = Math.floor(100 * gross / (100 + rate));
        const nearby = [origin-1, origin, origin+1, origin+2].filter(x => x >= 0);
        const possible = nearby.some(x => x + Math.floor((x * rate + 50) / 100) === gross);
        assert.equal(inversion.matches, possible);
        results.cases++;
        if (!estimate.matches) {
          results.drift++;
          const status = possible ? 'resolvableDrift' : 'unreachable';
          results[status]++;
          const key = status + '-' + rate + '-' + (total > gross ? 'over' : 'under');
          results.examples[key] ??= { order, observed:estimate.rebuilt };
        } else assert.equal(possible, true);
      }
    }
  }
}
assert.equal(results.cases, 12000);
assert.equal(results.drift, results.unreachable + results.resolvableDrift);
mkdirSync('out', {recursive:true});
writeFileSync('out/sweep.json', JSON.stringify(results, null, 2) + '\n');
const summary = [
  '## Centprobe synthetic grid',
  '',
  'Offset ' + offset + ' cents. All ' + results.cases + ' reference checks passed.',
  '',
  '| Rounded unit policy | Cases |', '|---|---:|',
  '| Reproduced the total | ' + (results.cases - results.drift) + ' |',
  '| Drift with an exact group alternative | ' + results.resolvableDrift + ' |',
  '| No exact cent net for this group | ' + results.unreachable + ' |',
  '',
  'These counts describe generated inputs only. They do not measure error rates in real orders.'
].join('\n') + '\n';
writeFileSync('out/summary.md', summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
