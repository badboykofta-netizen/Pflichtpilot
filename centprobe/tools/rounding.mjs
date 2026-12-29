import { trim, rowsOf } from './fixture.mjs';
import { decimal, halfUp, requireInput } from './money.mjs';

// Experimental policy: round the net unit price before multiplying by quantity.
// Combine rounded line nets at each tax rate, then round the tax once per group.
export function round(input) {
  const order = trim(input);
  const groups = new Map();
  for (const row of rowsOf(order)) {
    const divisor = 100n + row.percent;
    const unitNet = halfUp(row.unit * 100n, divisor);
    const allowance = halfUp(row.discount * 100n, divisor);
    const net = unitNet * row.quantity - allowance;
    requireInput(net >= 0n, 'NEGATIVE_ROUNDED_NET');
    const group = groups.get(row.percent) ?? { net: 0n, gross: 0n };
    group.net += net;
    group.gross += row.gross;
    groups.set(row.percent, group);
  }
  let rebuilt = 0n, gross = 0n;
  const rates = [];
  for (const [percent, group] of groups) {
    const tax = halfUp(group.net * percent, 100n);
    const subtotal = group.net + tax;
    rebuilt += subtotal;
    gross += group.gross;
    rates.push({ percent: Number(percent), net: decimal(group.net), tax: decimal(tax),
      components: decimal(group.gross), rebuilt: decimal(subtotal),
      delta: decimal(subtotal - group.gross) });
  }
  return { rebuilt: decimal(rebuilt), rebuiltMinusComponents: decimal(rebuilt - gross),
    matches: rebuilt === gross, rates };
}
