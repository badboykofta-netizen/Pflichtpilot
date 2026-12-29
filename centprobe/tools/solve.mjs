import { decimal, halfUp, requireInput } from './money.mjs';
import { trim, rowsOf } from './fixture.mjs';

// For n >= 0 in cents, f(n) = n + halfUp(n * rate / 100) increases strictly.
// At floor(100*g/(100+rate)), f <= g. At the next integer, f >= g.
// Hence only these two neighbours can reconstruct g under this policy.
export function bracket(gross, rate) {
  requireInput(typeof gross === 'bigint' && gross >= 0n && [0n, 7n, 19n].includes(rate),
    'INVALID_GROUP');
  const lo = gross * 100n / (100n + rate);
  const choices = [lo, lo + 1n].map(net => {
    const tax = halfUp(net * rate, 100n);
    return { net: decimal(net), tax: decimal(tax), gross: decimal(net + tax),
      delta: decimal(net + tax - gross) };
  });
  const exact = choices.find(c => c.delta === '0.00');
  return { percent: Number(rate), target: decimal(gross), exact: Boolean(exact),
    choices: exact ? [exact] : choices };
}

export function solve(input) {
  const sums = new Map();
  for (const row of rowsOf(trim(input))) {
    sums.set(row.percent, (sums.get(row.percent) ?? 0n) + row.gross);
  }
  const groups = [...sums].map(([rate, gross]) => bracket(gross, rate));
  return { matches: groups.every(g => g.exact), groups };
}
