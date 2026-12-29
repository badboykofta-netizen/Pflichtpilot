# Centprobe

**Why did two items at €1.99 turn into €3.97?** Inspect the arithmetic offline.
The €3.98 target falls between €3.97 and €3.99 if the group net must be in
whole cents and 19% tax is rounded half up. A change to the line price alone
cannot always close the gap under that rule.

Use Node.js 24 from the Centprobe directory. No installation or API key is required.

```sh
node --test
node cli.mjs check cases/pair.json
node cli.mjs round cases/mixed.json
node cli.mjs solve cases/pair.json
node cli.mjs shrink cases/mixed.json
node scripts/sweep.mjs
```

The two difference examples (`round` and `solve` above) deliberately exit 1.

| Tool | Command | Result |
|---|---|---|
| Fixture | trim / shrink | Keep arithmetic inputs, then remove rows while preserving signed drift. |
| Control | check | Compare the declared total with products less discounts plus shipping. |
| Rounding lab | round / solve | Trace the reconstruction and check which group totals are attainable. |

See the [method, source links and reproduction](docs/method.md). Only use synthetic data.
Built with AI assistance. MIT licensed.
