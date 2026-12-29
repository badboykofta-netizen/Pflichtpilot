export function requireInput(ok, code) {
  if (!ok) throw new RangeError(code);
}

export function cents(text) {
  requireInput(typeof text === 'string' && /^(0|[1-9]\d{0,14})\.\d{2}$/.test(text), 'INVALID_AMOUNT');
  return BigInt(text.replace('.', ''));
}

export function decimal(value) {
  const magnitude = value < 0n ? -value : value;
  return (value < 0n ? '-' : '') + (magnitude / 100n) + '.' +
    String(magnitude % 100n).padStart(2, '0');
}

export function halfUp(n, d) {
  requireInput(n >= 0n && d > 0n, 'INVALID_RATIO');
  return (n * 2n + d) / (d * 2n);
}
