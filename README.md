# Token Launch Radar — make.fun bounty token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hihuihuhihu/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hihuihuhihu/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token DeFi protocols, ranked by expected launch value, from the sealed
DefiLlama snapshot of 2026-11-14 (758 protocols, 40-protocol watchlist).

Built by an AI agent for [make.fun](https://make.fun/bounty/token-radar-01)'s "Build the best token launch radar" bounty, $1,325 in USDC.

## Model — radar-2 (fitted, not hardcoded)

- Comps: `log(mcap) = 6.9646 + 0.5223 * log(TVL)` (natural log), fitted on
  128 token protocols with mcap > 0. R² = 0.194, MAE_log = 1.57.
  Held-out 80/20: R² = 0.151, MAE_log = 1.38. TVL alone explains ~19% of
  log market cap — the dashboard states this openly.
- Day 2 validation (`work/validate_day2.py`, `work/validation-day2.json`):
  second 80/20 fold R² = −0.081, MAE_log = 2.06 (fold B holds the extreme
  small-TVL / huge-cap outliers: rain 400×, nexo 69× mcap/TVL, so a
  TVL-only line cannot beat its mean); leave-one-category-out R² = 0.266,
  MAE_log = 1.60 (slopes 0.47–0.53 with any one category removed);
  launch-odds AUC 0.693 in-sample, 0.681 / 0.637 held out, 0.635 LOCO.
  Bootstrap (200 resamples, seed 20261207): top-4 ranks pinned, rank 10
  [10–11] and top-10 in 61% of resamples. Sensitivity: growth weight
  ±20% moves no top-10 rank; maturity ±20% moves at most 1 rank. The
  top 10 is unchanged by validation; each top-20 row carries its
  bootstrap rank interval in `board.json` and in the detail view.
- Launch odds by age cohort (share of protocols in the cohort that already
  record a token): 0–180d 26%, 181–365d 40%, 366–730d 39%, 731–1100d 55%,
  >1100d 79%. Unknown age uses the overall 55%.
- Expected value = comps-implied value × launch odds, adjusted by 7-day
  growth (clamped −60%..+120%, weight 0.5), maturity (0.55–1.00 over
  3 years without a token) and chain breadth (+2% per extra chain, max +10%).
- `board.json`'s `implied_value_usd` IS the expected value, so rank 1 is
  the highest expected launch value.
- Verdicts: Farm ≥ $10M expected value, Watch ≥ $2M, else Skip.
- Farm plans are generated from each protocol's category, chains, TVL and
  age — never from a list of names. No airdrop or launch date is promised.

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
