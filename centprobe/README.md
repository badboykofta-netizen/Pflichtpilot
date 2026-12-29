# Centprobe

Use three offline tools on synthetic, tax-inclusive EUR orders. Node.js 24, no install.

- node cli.mjs trim cases/mixed.json keeps just the arithmetic inputs.
- node cli.mjs check cases/mixed.json reconciles gross prices, discounts and shipping.
- node cli.mjs round cases/mixed.json reconstructs gross from rounded unit nets.
- node --test runs the regression suite.

The mixed sample selects arithmetic fields from [the public Pflichtpilot sample](https://github.com/badboykofta-netizen/Pflichtpilot/blob/4dec73aa87a5ffcd80adae4757cbbca75cf72aa8/tests/fixtures/order-b2b-de.json).
It intentionally fails both checks for different reasons. A comparison returns 1 for
a difference, 2 for invalid input, 0 for a match. The input format supports one tax
rate of 0, 7 or 19 percent per line. This is a narrow experiment for software tests.
No invoice validation or tax advice. Review amounts and quantities before sharing.

Built with AI assistance. MIT licensed.
