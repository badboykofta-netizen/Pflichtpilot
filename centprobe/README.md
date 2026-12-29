# Centprobe

**Why did two €1.99 items turn into €3.97?**
At 19%, whole-cent group nets of €3.34 and €3.35 give €3.97 and €3.99
when tax is rounded half up. Under that policy **no whole-cent group net**
reconstructs €3.98. Centprobe shows both neighbours and leaves the input alone.

Three offline tools for maintainers of checkout, receipt and invoice software.
Use Node.js 24. No package installation, external service, shop or API key is needed.
[Deutsch](docs/de.md) · [Method and reproduction](docs/method.md) · [Changelog](CHANGELOG.md)

## Run in under a minute

```sh
git clone --branch centprobe --single-branch https://github.com/badboykofta-netizen/Pflichtpilot.git
cd Pflichtpilot/centprobe
node --test
node scripts/demo.mjs
```

Open `out/centprobe.html` in your browser. Try the pair, switch to the mixed order,
adjust a price or download a test case. The page uses the same functions as the CLI.
To run tests or the demo independently, copy just the `centprobe` directory.
Only the optional pinned replay needs the parent source.

## Three tools

| Tool | Try it with Node | What you learn |
|---|---|---|
| Fixture reduction | `node cli.mjs trim cases/mixed.json` | Select just the arithmetic inputs. |
| Fixture reduction | `node cli.mjs shrink cases/mixed.json` | Remove rows preserving the signed rounding gap and recompute the test header. |
| Total check | `node cli.mjs check cases/mixed.json` | Compare the header and the gross sum of products, allocated discounts and shipping. |
| Total check | `node cli.mjs expense cases/expense.json` | Review a [saved Amazon Textract response](docs/expense.md) locally. |
| Rounding lab | `node cli.mjs round cases/mixed.json` | Rebuild gross totals by rounding unit nets first. |
| Rounding lab | `node cli.mjs solve cases/pair.json` | Test whether any whole-cent net produces the target for each rate. |

All commands print JSON. Use `-` for standard input. Exit 0 means the projection
succeeded or the requested comparison passed. Exit 1 indicates a difference or
review flag. Exit 2 signals invalid, unsupported or unreadable input.
The examples intentionally include discrepancies.

## Two differences in one test order

A [public test order](https://github.com/badboykofta-netizen/Pflichtpilot/blob/4dec73aa87a5ffcd80adae4757cbbca75cf72aa8/tests/fixtures/order-b2b-de.json)
declares €432.30. The rows add up to €334.60. The pinned invoice builder returns
€334.62. Correcting only the test header leaves a separate two-cent discrepancy.
Run `node scripts/replay.mjs` from the directory above to reproduce both cases.
The second example is synthetic. These observations concern fixtures only.

| Check | Command | Evidence |
|---|---|---|
| Pinned source | `node scripts/replay.mjs` | [Expected JSON](docs/replay.json) |
| Fixed grid | `node scripts/sweep.mjs 0` | [12,000 synthetic cases](docs/baseline.md) |
| Moving grid | `node scripts/sweep.mjs --daily` | A replayable offset, summary and counterexamples in `out/` |

## Scope

- Nonnegative tax-inclusive EUR amounts as strings with two decimal places. Positive integer quantities up to one million, one explicit rate of 0, 7 or 19 percent per row. Up to 500 product rows, 50 shipping rows and 50 discounts per row. The shrinker accepts at most 60 rows.
- Use the supplied fixture shape. Amounts without explicit allocations, refunds, extra fees, duties, negative amounts, multiple currencies and most real storefront payloads are outside the model. Unrecognized fields are ignored. Validate conversions independently.
- The shrinker is locally minimal with respect to single-row deletions. It deliberately rewrites the **new** header, so use trim when studying a header mismatch.
- Aggregation can mask opposite rounding effects. Examine individual rates. This is diagnostic software for synthetic cases, with no claims of tax, schema or invoice compliance.
- Amounts and quantities can identify a purchase even after projection. Never submit production data in issues, logs, demonstrations or fixtures.

## Contributing

Start with a synthetic counterexample and the expected arithmetic.
See [contributing](CONTRIBUTING.md). The initial checkpoints were built in one
AI-assisted development session. MIT licensed. No external adoption is implied.
