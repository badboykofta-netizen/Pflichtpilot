# A useful example is small

Use Node.js 24 and run `node --test` inside this directory.
Prefer one reproducible issue at a time. Include a synthetic JSON fixture, expected
and observed results, the precise rounding policy, command and runtime version.
Remove all real business identifiers, document images, personal records and keys.
If the issue involves a price calculation, write the arithmetic independently.
Code changes should add a regression test and keep the offline path dependency-free.

## Useful next experiments

- Compare per-line and per-group rounding as two named policies. Report examples where their effects cancel across groups.
- Extend the generated grid with two-item baskets and discounts split across rates. Verify against an independent forward table.
- Detect ambiguous decimal formats in additional *synthetic* expense exports and explain each rejection.

Do not rewrite original invoices, silently infer missing rates or introduce network
requests. Keep generated output in `out/`. Explain any use of AI assistance.
