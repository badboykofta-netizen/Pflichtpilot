# Review a saved expense response

Run `node cli.mjs expense cases/expense.json` on Node.js 24.
The example is synthetic and uses the field layout of
[Amazon Textract AnalyzeExpense](https://docs.aws.amazon.com/textract/latest/dg/invoices-receipts.html).
This offline reader does no optical character recognition and sends nothing to AWS.

The comparison uses one summary TOTAL and the sum of all row PRICE fields.
PRICE already represents the line total. UNIT_PRICE and QUANTITY are ignored.
Use documents where the rows should include all components of the gross amount.
The result is a consistency check on extracted numbers. A mismatch can indicate
a legitimate adjustment, a missing line, a different tax basis or an extraction error.
Even a perfect arithmetic match cannot certify the source document.

Only one complete expense with up to 500 rows is supported. Each amount needs
an explicit EUR code or euro marker, two fractional digits, no grouping and
no sign. Missing and duplicate fields, partial responses and mixed currencies
stop the comparison. The script flags a confidence below 90 or missing for the
type or value of a selected field. This is a conservative test threshold, not a
calibrated probability. Additional summary charges or tax also trigger review.
The tool never invents a tax rate, silently adds charges or prints the raw text.
