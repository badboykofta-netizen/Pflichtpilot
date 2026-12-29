import { requireInput } from './money.mjs';
import { trim } from './fixture.mjs';
import { check } from './check.mjs';
import { round } from './rounding.mjs';

// Remove rows while preserving the *signed* reconstruction difference.
// A synthetic header isolates this difference from the original declared total.
export function shrink(input) {
  let order = trim(input);
  requireInput(order.line_items.length + order.shipping_lines.length <= 60, 'SHRINK_LIMIT');
  const target = round(order).rebuiltMinusComponents;
  requireInput(target !== '0.00', 'NO_DRIFT');
  let changed;
  do {
    changed = false;
    for (const key of ['shipping_lines', 'line_items']) {
      const min = key === 'line_items' ? 1 : 0;
      for (let i = order[key].length - 1; i >= 0 && order[key].length > min; i--) {
        const candidate = { ...order, [key]: order[key].filter((_, j) => i !== j) };
        if (round(candidate).rebuiltMinusComponents === target) {
          order = candidate;
          changed = true;
        }
      }
    }
  } while (changed);
  return trim({ ...order, total_price: check(order).components });
}
