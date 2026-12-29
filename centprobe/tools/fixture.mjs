import { cents, requireInput } from './money.mjs';

// Rebuild a new object for every row. Never copy unknown metadata.
export function trim(order) {
  requireInput(order?.currency === 'EUR' && order.taxes_included === true, 'UNSUPPORTED_ORDER');
  cents(order.total_price);
  requireInput(Array.isArray(order.line_items) && order.line_items.length > 0, 'NO_ITEMS');
  requireInput(order.shipping_lines === undefined, 'SHIPPING_UNSUPPORTED');
  const line_items = order.line_items.map(item => {
    requireInput(Number.isSafeInteger(item?.quantity) && item.quantity > 0, 'INVALID_QUANTITY');
    cents(item.price);
    requireInput(item.discount_allocations === undefined, 'DISCOUNTS_UNSUPPORTED');
    const rate = item.tax_lines?.[0]?.rate;
    requireInput(Array.isArray(item.tax_lines) && item.tax_lines.length === 1 &&
      [0, 0.07, 0.19].includes(rate), 'INVALID_RATE');
    return { quantity: item.quantity, price: item.price, tax_lines: [{rate}] };
  });
  return { currency: 'EUR', taxes_included: true, total_price: order.total_price, line_items };
}
