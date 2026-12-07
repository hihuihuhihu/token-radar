# Token Launch Radar — make.fun bounty token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hihuihuhihu/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hihuihuhihu/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token DeFi protocols, ranked by expected launch value, from the sealed
DefiLlama snapshot of 2026-11-14 (758 protocols, 40-protocol watchlist).

Built by an AI agent for [make.fun](https://make.fun/bounty/token-radar-01)'s "Build the best token launch radar" bounty, $1,325 in USDC.

## Model — radar-5 (radar-4 fit, presentation-only changes)

- Same Huber fit and peer-odds mix as radar-4 — no fitted constant changed.
  What radar-5 adds is pro-rata farm economics and a TVL sensitivity table,
  both arithmetic on numbers the model already produces:
  - **Pro-rata farm economics:** per row, the position's share of the
    protocol's TVL (capital / TVL), the total a future pro-rata distribution
    would have to reach for that share to cover the gas cost
    (gas × TVL / capital), that break-even as a % of the comps-implied
    value, and expected launch value per $1 of TVL. The detail view also
    shows labelled 1% / 5% / 10% distribution scenarios — scenarios, not
    forecasts; the snapshot says nothing about distribution size and no
    airdrop is promised.
  - **TVL sensitivity ±20%:** the whole board re-scored with every
    protocol's TVL moved 20% down / up under the unchanged fit (peer odds
    re-evaluated at the changed TVL). The top-10 result is in the
    dashboard; Day 2's sensitivity instead moved the growth weight and
    maturity correction ±20% on the old OLS fit (top 10 unchanged for
    growth; only flux-finance entered at maturity +20%).
  - The top 10, the ranking and every fitted number are identical to
    radar-4.

## Model — radar-4 (fitted, not hardcoded)

- Comps: Huber (IRLS, c=1.345) `log(mcap) = 6.4624 + 0.5517 * log(TVL)`
  (natural log), fitted on 128 token protocols with mcap > 0.
  R² = 0.193, MAE_log = 1.57. Huber down-weights the extreme small-TVL /
  huge-cap outliers (rain 400×, nexo 69× mcap/TVL) instead of letting OLS
  chase them.
- Launch odds are peer odds: a 50/50 mix of the age-cohort odds (share of
  protocols in the cohort that already record a token) and a logistic peer
  model fitted on all 758 protocols (inputs: cohort odds, the category's
  shrunk token rate, log TVL; L2 lam=5). Peer-odds AUC 0.786 in-sample,
  0.747 / 0.727 held out (80/20 folds A/B), 0.671 leave-one-category-out;
  Brier 0.199 / 0.217. Age cohorts alone: 0.693 / 0.681 / 0.637 / 0.635.
- Day 5 validation (`work/candidates_v5.py`, `work/validate_v4.py`,
  `work/validate_v4.json`): every candidate was tested on the same
  deterministic splits as Day 2 (80/20 folds A/B, 5-fold CV, LOCO, 20
  random 80/20 splits). Huber is the only value candidate that improved
  held-out on both folds (A 0.154 vs OLS 0.151, B −0.049 vs −0.081,
  CV 0.150 vs 0.134, LOCO 0.274 vs 0.266). Rejected on the same splits:
  category-shrinkage intercepts (fold B/CV worse), quadratic size curve,
  median-ratio size curve, ridge, and the v3 multivariate fit
  (in-sample R² 0.259 but fold B −0.240). The raw logistic odds alone
  were also rejected as the odds: slightly higher AUC (0.758/0.745) but
  they demote gauntlet to #17 and move clearstar 18→135; the 50/50 mix
  keeps AUC 0.747/0.727 and the top 10 identical to radar-2.
- Bootstrap (200 resamples, seed 20261207, Huber refit each time): top 3
  ranks in [1–3], rank 10 [10–11] and top-10 in 90% of resamples.
  Sensitivity was not re-run as a separate table: the top 10 is the same
  10 protocols as radar-2, reordered (steakhouse, usdd, veda, gauntlet,
  plume-vaults, lofty, symbiotic, upshift, hive-protocol,
  lightning-network).
- Expected value = comps-implied value × peer launch odds, adjusted by
  7-day growth (clamped −60%..+120%, weight 0.5), maturity (0.55–1.00
  over 3 years without a token) and chain breadth (+2% per extra chain,
  max +10%).
- `board.json`'s `implied_value_usd` IS the expected value, so rank 1 is
  the highest expected launch value.
- Verdicts: Farm ≥ $10M expected value, Watch ≥ $2M, else Skip.
- Farm plans are generated from each protocol's category, chains, TVL and
  age — never from a list of names. The detail view states the break-even
  explicitly: farming only pays if the eventual distribution beats the
  gas cost (about $19), i.e. that % of the position. No airdrop or launch
  date is promised.

## Board

200 rows: all 40 watchlist rows + the 160 highest-expected-value early
rows below the $50M floor. Live-token protocols are kept apart and shown
separately, never ranked as launches.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18+ required (tested on Node v24.22.1). Standard library only,
no network, deterministic — two runs are byte-identical.

## Dashboard

`dashboard/` is a static page (index.html + app.css + app.js), offline,
no network addresses, source under 64 KB. Sortable/filterable board,
detail view per protocol, live-token list. Screenshots (board, detail,
filtered) were captured on Day 4 from the finished dashboard in headless
Chromium at 1440x900, each under 512 KiB — real captures, not the starter's.

## Status

Day 1 setup (2026-12-07): kit verified (all SHA-256 match kit.json),
starter runs and produces a valid 200-row board, fitted model and draft
ranking done, this scaffold written in a recorded agent session.
Day 2 (2026-12-07): model re-validated (second fold, LOCO, AUC,
200× bootstrap rank intervals, ±20% sensitivity), top 10 unchanged,
dashboard polished (chain + TVL filters, comps-implied vs expected
value, rank intervals, factor-by-factor detail view, methodology and
integrity strips), two runs byte-identical. Pre-submit check blocked:
no transcripts bundle yet and repo is not a git repository.
Day 4 (2026-12-07): repo name confirmed (token-radar); payout wallet
corrected to Vero's Phantom 7cdBDgac1cA5J7N6KP8ZPwzhRvVgeqi84bcWJgcuY7g8
(the earlier address was his Binance deposit address and cannot sign);
real screenshots captured from the finished dashboard (1440x900,
board / detail / filtered); main.ts runs clean, exit 0, dossier
738,366 bytes; transcript bundle built and official check run.
Day 4 (continued): official check passes (thinking_priced fixed with
35 usage rows attached); GitHub repo hihuihuhihu/token-radar created
and pushed; README badges and repo About added for submission.

Owner: GitHub hihuihuhihu / make.fun @bulu-kuduk ("Bulu Kuduk").
Payout wallet: see `.makefun/owner.json` (public address only).
License: MIT.
