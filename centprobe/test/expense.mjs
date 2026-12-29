import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expense } from '../tools/expense.mjs';
function sample() {
  const data = JSON.parse(readFileSync(new URL('../cases/expense.json', import.meta.url)));
  const doc = data.ExpenseDocuments[0];
  const row = doc.LineItemGroups[0].LineItems[0].LineItemExpenseFields;
  return {data, doc, row, total: doc.SummaryFields[0]};
}
test('saved expense uses PRICE exactly once and ignores UNIT_PRICE', () => {
  const { data } = sample();
  assert.deepEqual(expense(data), {currency:'EUR',total:'12.40', rowSum:'12.40',
    prices:['2.50','9.90'], totalMinusRows:'0.00', flags:[], matches:true});
});
test('a summary charge triggers review even when the numbers match', () => {
  const {doc,data} = sample();
  doc.SummaryFields.push({Type:{Text:'TAX'}});
  assert.deepEqual(expense(data).flags,['CHECK_SUMMARY_ADJUSTMENTS']);
  assert.equal(expense(data).matches,false);
});
test('a missing or low confidence is visible without exporting OCR text', () => {
  const {data,row,doc} = sample();
  row[0].ValueDetection.Confidence = 89;
  doc.SummaryFields.push({Type:{Text:'VENDOR_NAME'},ValueDetection:{Text:'private'}});
  assert.deepEqual(expense(data).flags,['CHECK_OCR_CONFIDENCE']);
  assert.ok(!JSON.stringify(expense(data)).includes('private'));
  delete row[0].ValueDetection.Confidence;
  assert.equal(expense(data).matches,false);
});
test('a one cent gap is signed', () => {
  const {data,total} = sample();
  total.ValueDetection.Text = '12.39 EUR';
  assert.equal(expense(data).totalMinusRows, '-0.01');
});
test('unknown currencies, thousands separators and negative values fail closed', () => {
  const {data,row} = sample();
  for (const t of ['1.234,56','1,234.56','-2,50','USD 2.50','2.50 € EUR']) {
    row[0].ValueDetection.Text = t;
    assert.throws(() => expense(data));
  }
  row[0].ValueDetection.Text = '€2.50';
  row[0].Currency.Code = 'USD';
  assert.throws(() => expense(data), /EXPECTED_EUR/);
  delete row[0].Currency;
  assert.equal(expense(data).matches, true);
  row[0].ValueDetection.Text = '2.50';
  assert.throws(() => expense(data), /EXPECTED_EUR/);
});
test('duplicate prices require human intervention', () => {
  const {data,row} = sample();
  row.push(row[0]);
  assert.throws(() => expense(data), /DUPLICATE_PRICE/);
});
test('multiple documents and paginated responses are refused', () => {
  const {data,doc} = sample();
  assert.throws(() => expense({...data,NextToken:'next'}));
  assert.throws(() => expense({...data,JobStatus:'PARTIAL_SUCCESS'}));
  assert.throws(() => expense({...data,ExpenseDocuments:[doc,doc]}));
});
test('several groups are summed without double-counting rows', () => {
  const {data,doc} = sample();
  const second = doc.LineItemGroups[0].LineItems.pop();
  doc.LineItemGroups.push({ LineItems:[second] });
  assert.equal(expense(data).matches,true);
});
