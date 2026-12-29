import { cents, decimal, requireInput } from './money.mjs';

// Narrow arithmetic review for a saved AnalyzeExpense response. No SDK or OCR.
// PRICE is the row total. Multiplying it by QUANTITY would count units twice.
function readField(fields, key, flags) {
  requireInput(Array.isArray(fields), 'INVALID_FIELDS');
  const hits = fields.filter(f => f?.Type?.Text === key);
  requireInput(hits.length === 1, 'MISSING_OR_DUPLICATE_' + key);
  const field = hits[0];
  const value = field.ValueDetection;
  const text = value?.Text;
  requireInput(typeof text === 'string', 'INVALID_EXPENSE_VALUE');
  const m = /^(?:(EUR|€)\s*)?((?:0|[1-9]\d{0,14})[.,]\d{2})(?:\s*(EUR|€))?$/.exec(text.trim());
  requireInput(m && !(m[1] && m[3]), 'AMBIGUOUS_AMOUNT');
  const currencies = [field.Currency?.Code, value.Currency?.Code].filter(c => c !== undefined);
  requireInput((currencies.length || m[1] || m[3]) && currencies.every(c => c === 'EUR'),
    'EXPECTED_EUR');
  for (const confidence of [field.Type.Confidence, value.Confidence]) {
    if (!Number.isFinite(confidence) || confidence < 90 || confidence > 100)
      flags.add('CHECK_OCR_CONFIDENCE');
  }
  return cents(m[2].replace(',', '.'));
}

export function expense(response) {
  requireInput(Array.isArray(response?.ExpenseDocuments) && response.ExpenseDocuments.length === 1,
    'EXPECTED_ONE_EXPENSE');
  requireInput(response.NextToken === undefined && !response.Warnings?.length &&
    (response.JobStatus === undefined || response.JobStatus === 'SUCCEEDED'), 'INCOMPLETE_EXPENSE');
  const doc = response.ExpenseDocuments[0];
  const flags = new Set();
  const total = readField(doc?.SummaryFields, 'TOTAL', flags);
  const extras = new Set(['SHIPPING_HANDLING_CHARGE', 'GRATUITY', 'DISCOUNT', 'SERVICE_CHARGE',
    'PRIOR_BALANCE', 'TAX']);
  if (doc.SummaryFields.some(f => extras.has(f?.Type?.Text)))
    flags.add('CHECK_SUMMARY_ADJUSTMENTS');
  requireInput(Array.isArray(doc.LineItemGroups) && doc.LineItemGroups.length > 0, 'NO_GROUPS');
  let sum = 0n;
  const prices = [];
  for (const group of doc.LineItemGroups) {
    requireInput(Array.isArray(group?.LineItems) && group.LineItems.length > 0, 'NO_ROWS');
    for (const row of group.LineItems) {
      requireInput(prices.length < 500, 'TOO_MANY_ROWS');
      const price = readField(row?.LineItemExpenseFields, 'PRICE', flags);
      prices.push(decimal(price));
      sum += price;
    }
  }
  if (total !== sum) flags.add('CHECK_TOTAL_GAP');
  return { currency:'EUR', total:decimal(total), rowSum:decimal(sum), prices,
    totalMinusRows:decimal(total - sum), flags:[...flags], matches:flags.size === 0 };
}
