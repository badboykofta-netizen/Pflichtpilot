import { trim, rowsOf } from './fixture.mjs';
import { cents, decimal } from './money.mjs';

export function check(input) {
  const order = trim(input);
  let products = 0n, shipping = 0n, discounts = 0n;
  const lines = rowsOf(order).map(row => {
    if (row.kind === 'product') products += row.unit * row.quantity;
    else shipping += row.unit;
    discounts += row.discount;
    return { kind: row.kind, quantity: Number(row.quantity), price: decimal(row.unit),
      discount: decimal(row.discount), gross: decimal(row.gross) };
  });
  const gross = products + shipping - discounts;
  const delta = cents(order.total_price) - gross;
  return { declared: order.total_price, products: decimal(products), shipping: decimal(shipping),
    discounts: decimal(discounts), components: decimal(gross),
    declaredMinusComponents: decimal(delta), matches: delta === 0n, lines };
}
