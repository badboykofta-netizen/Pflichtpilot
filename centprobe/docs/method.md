# What the numbers mean

For this experiment a row's gross is its inclusive unit price times its quantity,
minus its allocated discounts. Shipping has quantity one. The control sum uses
these values directly and ignores the order header until comparison.

The second calculation converts an inclusive price to a net unit **using
nearest-cent, half-up rounding**, multiplies by quantity and subtracts a separately
rounded net discount. It sums the resulting net lines by tax rate, computes tax
once per rate, then adds it back. The two computations use integer cents.
The reported reconstruction difference is rebuilt gross minus component gross.
A match in aggregate can hide opposite differences at individual rates.

## Can any whole-cent net reproduce this gross?

For nonnegative cents n and a fixed percentage r, define
`f(n) = n + floor((n*r + 50)/100)`. This strictly increasing function may skip
a cent. Set `m = floor(100*g/(100+r))` for target g. Before rounding, the two
values at m and m + 1 straddle g. Nearest-integer rounding is monotone and
leaves g unchanged. Hence `f(m) <= g <= f(m+1)`. If neither equals g there is
no whole-cent net that works under this rule. This says nothing about alternative
policies, higher-precision prices, separate adjustments or legal requirements.
An exact group net does not establish a valid per-line allocation.

## Reproduction

The [input](https://github.com/badboykofta-netizen/Pflichtpilot/blob/4dec73aa87a5ffcd80adae4757cbbca75cf72aa8/tests/fixtures/order-b2b-de.json)
and [builder](https://github.com/badboykofta-netizen/Pflichtpilot/blob/4dec73aa87a5ffcd80adae4757cbbca75cf72aa8/app/lib/einvoice/build.ts)
are pinned. In this directory's parent (the Centprobe project), run
`node scripts/replay.mjs /path/to/Pflichtpilot`. The script reads four files
from an existing checkout. It normalizes line endings and restores one redundant
regex escape removed by the integration branch. It verifies the original SHA-256
digests, strips TypeScript types
and redirects one relative import in memory. Only the reviewed, pinned modules are
imported. No store, customer data, PDF generation or schema validator is involved.
The second case replaces the products, shipping and header with a synthetic pair.

| Case | Header | Components | Builder | Rebuilt minus components |
|---|---:|---:|---:|---:|
| Public test order | 432.30 | 334.60 | 334.62 | +0.02 |
| Two units at 1.99 | 3.98 | 3.98 | 3.97 | −0.01 |

The public order's arithmetic is 2 × 149.90 + 39.90 − 10.00 + 4.90.
Its header differs from the component sum by 97.70. This is separate from the
two-cent round trip. No conclusion about a live invoice follows.

## Stress test

`node scripts/sweep.mjs 0` checks 250 prices from 0.01 through 2.50,
eight quantities from 1 to 8, three rates (0, 7, 19) and two discounts (0 or
one cent). The small domain permits a separate integer reference implementation.
Another test enumerates forward totals from net amounts and verifies the inverse
for every gross cent from 0.00 to 100.00 at each rate. The generated grid is
deliberately skewed towards low prices. Never use these counts as field estimates.

Use `node scripts/sweep.mjs --daily` to move the window by UTC day. Replay a run
by passing its reported offset. Summary and deterministic examples land in
`out/`. No file from a user is processed by the sweep.
