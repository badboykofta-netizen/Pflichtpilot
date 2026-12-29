import { trim } from './fixture.mjs';
import { cents, decimal, halfUp } from './money.mjs';
import { check } from './check.mjs';

export function round(input) {
  const order = trim(input);
  const groups = new Map();
  for (const item of order.line_items) {
    const percent = BigInt(Math.round(100 * item.tax_lines[0].rate));
    const unitNet = halfUp(cents(item.price) * 100n, 100n + percent);
    groups.set(percent, (groups.get(percent) ?? 0n) + unitNet * BigInt(item.quantity));
  }
  let rebuilt = 0n;
  for (const [percent, net] of groups) rebuilt += net + halfUp(net * percent, 100n);
  const delta = rebuilt - cents(check(order).components);
  return { rebuilt: decimal(rebuilt), rebuiltMinusComponents: decimal(delta), matches: delta === 0n };
}
