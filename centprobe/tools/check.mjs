import { trim } from './fixture.mjs';
import { cents, decimal } from './money.mjs';

export function check(input) {
  const order = trim(input);
  const gross = order.line_items.reduce((sum, item) =>
    sum + cents(item.price) * BigInt(item.quantity), 0n);
  const delta = cents(order.total_price) - gross;
  return { declared: order.total_price, components: decimal(gross),
    declaredMinusComponents: decimal(delta), matches: delta === 0n };
}
