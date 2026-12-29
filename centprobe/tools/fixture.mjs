import { cents, requireInput } from './money.mjs';

// This projection deliberately keeps the arithmetic. Review amounts before sharing.
function optionalList(items, limit) {
  if (items === undefined) return [];
  requireInput(Array.isArray(items) && items.length <= limit, 'INVALID_LIST');
  return items;
}

function project(item, shipping) {
  const quantity = shipping ? 1 : item?.quantity;
  requireInput(Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 1_000_000,
    'INVALID_QUANTITY');
  requireInput(!shipping || item?.quantity === undefined || item.quantity === 1,
    'SHIPPING_QUANTITY');
  const price = item?.price;
  const before = cents(price) * BigInt(quantity);
  const rate = item.tax_lines?.[0]?.rate;
  requireInput(Array.isArray(item.tax_lines) && item.tax_lines.length === 1 &&
    [0, 0.07, 0.19].includes(rate), 'INVALID_RATE');
  let discounts = 0n;
  const allocations = optionalList(item.discount_allocations, 50).map(row => {
    discounts += cents(row?.amount);
    return { amount: row.amount };
  });
  requireInput(discounts <= before, 'EXCESS_DISCOUNT');
  const result = { price, tax_lines: [{rate}], discount_allocations: allocations };
  if (!shipping) result.quantity = quantity;
  return result;
}

export function trim(order) {
  requireInput(order?.currency === 'EUR' && order.taxes_included === true, 'UNSUPPORTED_ORDER');
  requireInput(Array.isArray(order.line_items) && order.line_items.length > 0 &&
    order.line_items.length <= 500, 'INVALID_ITEMS');
  cents(order.total_price);
  for (const key of ['refunds', 'returns', 'duties', 'additional_fees']) {
    requireInput(order[key] === undefined || (Array.isArray(order[key]) && !order[key].length),
      'UNSUPPORTED_ADJUSTMENT');
  }
  for (const key of ['total_tip_received', 'total_duties', 'total_additional_fees']) {
    requireInput(order[key] === undefined || order[key] === '0.00', 'UNSUPPORTED_ADJUSTMENT');
  }
  requireInput(!['refunded', 'partially_refunded', 'voided'].includes(order.financial_status),
    'UNSUPPORTED_STATUS');
  return {
    currency: 'EUR', taxes_included: true, total_price: order.total_price,
    line_items: order.line_items.map(item => project(item, false)),
    shipping_lines: optionalList(order.shipping_lines, 50).map(item => project(item, true))
  };
}

// Internal intermediate form. Monetary values stay in integer cents throughout.
export function rowsOf(order) {
  return [...order.line_items, ...order.shipping_lines].map((item, index) => {
    const quantity = BigInt(item.quantity ?? 1);
    const unit = cents(item.price);
    const discount = item.discount_allocations.reduce((s, row) => s + cents(row.amount), 0n);
    const percent = BigInt(Math.round(item.tax_lines[0].rate * 100));
    const kind = index < order.line_items.length ? 'product' : 'shipping';
    return { kind, quantity, unit, discount, percent, gross: unit * quantity - discount };
  });
}
