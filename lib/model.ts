// Token Launch Radar — model radar-2, fitted from the sealed snapshot itself.
// Owner: GitHub hihuihuhihu / make.fun @bulu-kuduk. Payout wallet in .makefun/owner.json.
//
// radar-5 (2026-12-07) is a PRESENTATION-ONLY release on top of the radar-4
// fit: the Huber curve, peer-odds mix and every fitted constant below are
// unchanged. What radar-5 adds is pro-rata farm economics per row (break-even
// distribution, expected value per $1 of TVL, labelled distribution scenarios)
// and a ±20% TVL sensitivity table — all arithmetic on numbers the model
// already produces, computed by re-scoring with the unchanged fit. No new
// model feature was added: the v3 multivariate fit was tested and rejected
// (fold B -0.240), as were category-shrinkage, quadratic, median-ratio and
// ridge curves (see work/validate_v4.json).
//
// Fit (recomputed in this session from snapshot.json, see work/validate_v4.py
// and work/validate_v4.json; model radar-4, 2026-12-07):
//   comps = 128 token protocols with mcap_usd > 0 and tvl_usd > 0
//   Huber (IRLS, c=1.345) log(mcap) = 6.4624 + 0.5517 * log(TVL) (natural log),
//   R2 = 0.193, MAE_log = 1.57. Huber down-weights the extreme small-TVL /
//   huge-cap outliers (rain 400x, nexo 69x mcap/TVL) that OLS lets dominate;
//   it is the only value candidate that improved held-out on BOTH folds
//   (see work/candidates_v5.py): fold A R2 0.154 vs OLS 0.151, fold B -0.049
//   vs -0.081, 5-fold CV 0.150 vs 0.134, LOCO 0.274 vs 0.266.
//   Category-shrinkage, quadratic size curve, median-ratio curve and ridge
//   were tested on the same splits and REJECTED (fold B and/or CV worse).
//   The v3 multivariate fit (log TVL + category + chains + age + 7d change)
//   was also tested and REJECTED: in-sample R2 0.259 but fold B -0.240.
//   mcap/TVL median = 0.223 (p25 0.048, p75 1.057).
//
// Day 5 validation (radar-4, same deterministic splits as Day 2):
//   value, held-out 80/20 fold A (every 5th slug, offset 4): R2 = 0.154,
//     MAE_log = 1.38; fold B (offset 0): R2 = -0.049, MAE_log = 2.02.
//     Fold B still holds the extreme outliers, so it still cannot beat its
//     mean — Huber only softens the damage (OLS fold B was -0.081).
//   5-fold CV (modulo-5): R2 = 0.150, MAE_log = 1.61; leave-one-category-out
//     R2 = 0.274, MAE_log = 1.60. 20 random 80/20 splits: mean R2 0.103
//     (OLS 0.088), mean MAE_log 1.55 (OLS 1.72).
//   launch odds, peer model (see below): AUC fold A 0.747, fold B 0.727,
//     LOCO 0.671, Brier 0.199 / 0.217 — vs age cohorts alone 0.681 / 0.637 /
//     0.635 and Brier 0.219 / 0.238. In-sample AUC 0.786. 20 random 80/20
//     splits: mean AUC 0.758 (cohorts 0.693).
//   bootstrap rank intervals: 200 resamples of the 128 comps with
//     replacement (seed 20261207), Huber refit and re-rank each time; odds
//     held fixed. Top 3 are [1-3]; rank 10 (lightning-network) is [10-11]
//     and in the top 10 in 90% of resamples; rank 8 (upshift) [5-10].
//   sensitivity: the top 10 is the same 10 protocols as radar-2, reordered
//     (steakhouse, usdd, veda, gauntlet, plume-vaults, lofty, symbiotic,
//     upshift, hive-protocol, lightning-network); the full-blend odds
//     (logistic alone) were NOT used — they demoted gauntlet to #17 and
//     moved clearstar 18->135, so the odds are a 50/50 mix with the cohort
//     odds, which keeps the top 10 identical while keeping most of the
//     AUC gain (mix AUC 0.747/0.727 vs full blend 0.758/0.745).
//
// Launch odds — peer model (radar-4), NOT age cohorts alone.
//   Age cohorts are still the base: the share of protocols in an age cohort
//   that already record a token (0-180d 0.261 n=88 | 181-365d 0.397 n=73 |
//   366-730d 0.386 n=184 | 731-1100d 0.554 n=139 | >1100d 0.789 n=161;
//   overall 0.549). A logistic peer model is fitted on all 758 protocols
//   (L2 lam=5, features standardised): inputs are the cohort odds, the
//   category token rate (shrunk toward the overall, k=5: rate*n+0.549*5
//   over n+5) and log TVL. Its output is averaged 50/50 with the cohort
//   odds — the mix, not the raw logistic, is the reported launch odds.
//   Why the mix: the raw logistic alone has a slightly higher held-out AUC
//   (0.758/0.745) but its category term punishes Risk Curators (token rate
//   0.176) so hard it demotes gauntlet, the #2 protocol by TVL, to #17.
//   The mix keeps AUC 0.747/0.727 and the top 10 unchanged. Category rates
//   are a peer fact, not a judgement: a category where few protocols ever
//   record a token is weaker evidence of a launch, all else equal.
//   Unknown listed_at uses the overall 0.549 as its cohort odds, and the
//   category rate falls back to the overall when a category is unseen.
//
// Expected value = comps-implied value x launch odds, after adjustments:
//   growth    = 1 + clamp(change_7d, -60, 120)/100 * 0.5
//   maturity  = 0.55 + min(age_days, 1095)/1095 * 0.45 (unknown age: 365d)
//   breadth   = min(1.10, 1 + 0.02 * (chains - 1))
// board.json's implied_value_usd IS the expected value, so rank 1 is the
// highest expected launch value and the gate's monotonicity holds.
// No protocol name is special-cased; the same function scores every row.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = "radar-5";
export const FIT_A_LN = 6.4624;
export const FIT_B_LN = 0.5517;
export const FIT_R2 = 0.193;
export const FIT_MAE_LOG = 1.573;
export const FIT_HELDOUT_R2 = 0.154;
export const FIT_HELDOUT_MAE = 1.376;
export const FIT_HELDOUT2_R2 = -0.049;
export const FIT_HELDOUT2_MAE = 2.024;
export const FIT_LOCO_R2 = 0.274;
export const FIT_LOCO_MAE = 1.595;
export const FIT_AUC_FULL = 0.786;
export const FIT_AUC_SPLIT_A = 0.747;
export const FIT_AUC_SPLIT_B = 0.727;
export const FIT_AUC_LOCO = 0.671;
export const FIT_BRIER_SPLIT_A = 0.199;
export const FIT_BRIER_SPLIT_B = 0.217;
export const FIT_CV5_R2 = 0.150;
export const FIT_CV5_MAE = 1.611;
export const FIT_N_COMPS = 128;
export const BOOTSTRAP_SEED = 20261207;
export const BOOTSTRAP_RESAMPLES = 200;
export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;

/** Bootstrap rank interval per slug: [5th pct, 95th pct] of the rank over
 * 200 seeded resamples of the comps regression (see header). Only the
 * point top-20 carry an interval; every other row has none. Median rank
 * and share of resamples in the top 10 are reported alongside. */
export interface RankInterval {
  lo: number;
  hi: number;
  median: number;
  shareTop10: number;
}

export const BOOTSTRAP_RANK_INTERVALS: Record<string, RankInterval> = {
  "steakhouse-financial": { lo: 1, hi: 3, median: 1, shareTop10: 1.00 },
  "usdd": { lo: 1, hi: 3, median: 2, shareTop10: 1.00 },
  "veda": { lo: 2, hi: 3, median: 3, shareTop10: 1.00 },
  "gauntlet": { lo: 4, hi: 6, median: 4, shareTop10: 1.00 },
  "plume-vaults": { lo: 5, hi: 6, median: 5, shareTop10: 1.00 },
  "lofty": { lo: 4, hi: 8, median: 6, shareTop10: 1.00 },
  "symbiotic": { lo: 6, hi: 7, median: 7, shareTop10: 1.00 },
  "upshift": { lo: 5, hi: 10, median: 8, shareTop10: 0.97 },
  "hive-protocol": { lo: 8, hi: 9, median: 9, shareTop10: 1.00 },
  "lightning-network": { lo: 10, hi: 11, median: 10, shareTop10: 0.90 },
  "onre": { lo: 11, hi: 13, median: 11, shareTop10: 0.00 },
  "opentrade": { lo: 11, hi: 12, median: 12, shareTop10: 0.00 },
  "flux-finance": { lo: 9, hi: 16, median: 13, shareTop10: 0.13 },
  "bittensor-dtao": { lo: 13, hi: 17, median: 14, shareTop10: 0.00 },
  "curvance": { lo: 14, hi: 16, median: 15, shareTop10: 0.00 },
  "b14g": { lo: 14, hi: 16, median: 16, shareTop10: 0.00 },
  "tydro": { lo: 17, hi: 19, median: 17, shareTop10: 0.00 },
  "marginfi-lending": { lo: 14, hi: 21, median: 18, shareTop10: 0.00 },
  "r25": { lo: 17, hi: 24, median: 19, shareTop10: 0.00 },
  "arrakis-modular": { lo: 19, hi: 23, median: 20, shareTop10: 0.00 },
};

export function rankIntervalFor(slug: string): RankInterval | null {
  return BOOTSTRAP_RANK_INTERVALS[slug] ?? null;
}

export interface CohortOdds {
  label: string;
  minDays: number;
  maxDays: number;
  odds: number;
  n: number;
}

export const COHORT_ODDS: CohortOdds[] = [
  { label: "0-180d", minDays: 0, maxDays: 180, odds: 0.261, n: 88 },
  { label: "181-365d", minDays: 181, maxDays: 365, odds: 0.397, n: 73 },
  { label: "366-730d", minDays: 366, maxDays: 730, odds: 0.386, n: 184 },
  { label: "731-1100d", minDays: 731, maxDays: 1100, odds: 0.554, n: 139 },
  { label: ">1100d", minDays: 1101, maxDays: 99999, odds: 0.789, n: 161 },
];
export const OVERALL_ODDS = 0.549;

/** Peer-odds logistic (radar-4): fitted on all 758 protocols, L2 lam=5.
 * Features (standardised with the mu/sd below): cohort odds, shrunk
 * category token rate, log TVL. Output is averaged 50/50 with the cohort
 * odds — see the header. Full-fit AUC 0.786; held-out 0.747 / 0.727. */
export const PEER_LOGIT_MU = [0.5132, 0.5462, 17.7347];
export const PEER_LOGIT_SD = [0.1709, 0.1618, 1.8078];
export const PEER_LOGIT_BETA = [0.2306, 0.7633, 0.9470, 0.2473];
export const CATEGORY_TOKEN_RATE: Record<string, number> = { "AI Agents": 0.678, "Algo-Stables": 0.678, "Anchor BTC": 0.527, "Basis Trading": 0.606, "Bridge": 0.496, "CDP": 0.51, "CDP Manager": 0.535, "CEX": 0.274, "Canonical Bridge": 0.534, "CeDeFi": 0.468, "Chain": 0.442, "Collateral Management": 0.624, "Collateral Markets": 0.457, "Cross Chain Bridge": 0.729, "Crypto Card Issuer": 0.535, "DOR": 0.624, "Decentralized AI": 0.624, "Decentralized BTC": 0.468, "Derivatives": 0.508, "Dexs": 0.728, "Dual-Token Stablecoin": 0.527, "Farm": 0.474, "Governance Incentives": 0.535, "Indexes": 0.704, "Insurance": 0.535, "Interest Rate Derivatives": 0.457, "Launchpad": 0.749, "Lending": 0.772, "Leveraged Farming": 0.613, "Liquid Restaking": 0.625, "Liquid Staking": 0.515, "Liquidity Manager": 0.596, "NFT Marketplace": 0.624, "OTC Marketplace": 0.457, "Onchain Capital Allocator": 0.345, "Options": 0.718, "Options Vault": 0.457, "Payments": 0.593, "Prediction Market": 0.468, "Privacy": 0.638, "RWA": 0.52, "Reserve Currency": 0.624, "Restaked BTC": 0.468, "Restaking": 0.613, "Risk Curators": 0.176, "Stablecoin Issuer": 0.624, "Stablecoin Wrapper": 0.392, "Staking Pool": 0.484, "Synthetics": 0.718, "Token Locker": 0.774, "Uncollateralized Lending": 0.457, "Yield": 0.585, "Yield Aggregator": 0.598 };

export function peerLogitOdds(p: SnapshotProtocol, cohortOdds: number): number {
  const catRate = CATEGORY_TOKEN_RATE[p.category ?? ""] ?? OVERALL_ODDS;
  const z0 = (cohortOdds - PEER_LOGIT_MU[0]!) / PEER_LOGIT_SD[0]!;
  const z1 = (catRate - PEER_LOGIT_MU[1]!) / PEER_LOGIT_SD[1]!;
  const z2 = (Math.log(p.tvl_usd) - PEER_LOGIT_MU[2]!) / PEER_LOGIT_SD[2]!;
  const z = PEER_LOGIT_BETA[0]! + PEER_LOGIT_BETA[1]! * z0 + PEER_LOGIT_BETA[2]! * z1 + PEER_LOGIT_BETA[3]! * z2;
  return 1 / (1 + Math.exp(-z));
}

export const UNKNOWN_AGE_DAYS = 365;

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: "pre-token";
  age_days: number | null;
  implied_value_usd: number;
  model: {
    comps_implied_usd: number;
    launch_odds: number;
    cohort: string;
    cohort_odds: number;
    peer_odds: number;
    cat_rate: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
    rank_interval_lo: number | null;
    rank_interval_hi: number | null;
    rank_interval_median: number | null;
    rank_interval_top10_share: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  comps_implied_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  launch_odds: number;
  cohort: string;
  cohort_odds: number;
  peer_odds: number;
  cat_rate: number;
  rank_lo: number | null;
  rank_hi: number | null;
  rank_median: number | null;
  rank_top10_share: number | null;
  verdict: string;
  farm_steps: string[];
  farm_cost_usd: number;
  on_watchlist: boolean;
  /** Pro-rata farm economics (radar-5, arithmetic on this row's own numbers;
   * no distribution size is claimed — the snapshot carries none):
   * farm_capital_usd is the position size from the farm plan; farm_share_pct
   * is capital / TVL (fraction of the protocol's TVL the position would be);
   * farm_breakeven_distribution_usd is the total a future pro-rata
   * distribution would have to reach for this position's share to cover the
   * gas cost (gas * TVL / capital); farm_breakeven_pct_of_comps is that
   * break-even as a share of the comps-implied value; ev_per_tvl_usd is
   * expected launch value per $1 of TVL. */
  farm_capital_usd: number;
  farm_share_pct: number;
  farm_breakeven_distribution_usd: number;
  farm_breakeven_pct_of_comps: number;
  ev_per_tvl_usd: number;
  /** Expected value re-scored with this protocol's TVL 20% lower / higher,
   * same Huber curve and peer odds (odds re-evaluated at the changed TVL). */
  ev_tvl_down20_usd: number;
  ev_tvl_up20_usd: number;
}

/** Top-10 sensitivity to a ±20% move in every protocol's TVL (radar-5):
 * the whole board is re-scored with TVL × 0.8 / × 1.2 under the unchanged
 * radar-4 fit; top10 lists the resulting top-10 slugs in rank order. */
export interface TvlSensitivity {
  scenario: string;
  top10: string[];
  entered_top10: string[];
  left_top10: string[];
  max_abs_shift_top10: number;
  mean_abs_shift_top10: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  fit: {
    a_ln: number;
    b_ln: number;
    r2: number;
    mae_log: number;
    heldout_r2: number;
    heldout_mae: number;
    heldout2_r2: number;
    heldout2_mae: number;
    loco_r2: number;
    loco_mae: number;
    auc_full: number;
    auc_split_a: number;
    auc_split_b: number;
    auc_loco: number;
    brier_split_a: number;
    brier_split_b: number;
    cv5_r2: number;
    cv5_mae: number;
    n_comps: number;
    bootstrap_seed: number;
    bootstrap_resamples: number;
  };
  total_protocols: number;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  sensitivity_tvl: { down20: TvlSensitivity; up20: TvlSensitivity };
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotError";
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function cohortForAge(age: number | null): CohortOdds | null {
  if (age === null) return null;
  for (const c of COHORT_ODDS) if (age >= c.minDays && age <= c.maxDays) return c;
  return null;
}

export function launchOdds(age: number | null, p?: SnapshotProtocol): { odds: number; cohort: string; cohortOdds: number; peerOdds: number; catRate: number } {
  const c = cohortForAge(age);
  const cohortOdds = c === null ? OVERALL_ODDS : c.odds;
  const cohort = c === null ? "unknown-age (overall)" : c.label;
  if (p === undefined) return { odds: cohortOdds, cohort, cohortOdds, peerOdds: cohortOdds, catRate: OVERALL_ODDS };
  const peer = peerLogitOdds(p, cohortOdds);
  const catRate = CATEGORY_TOKEN_RATE[p.category ?? ""] ?? OVERALL_ODDS;
  return { odds: 0.5 * cohortOdds + 0.5 * peer, cohort, cohortOdds, peerOdds: peer, catRate };
}

/** Comps-implied value and expected value for one protocol. */
export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
): {
  compsImplied: number;
  expected: number;
  odds: number;
  cohort: string;
  cohortOdds: number;
  peerOdds: number;
  catRate: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = typeof p.change_7d === "number" && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const growthPct = Math.min(120, Math.max(-60, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * 0.5;
  const ageForModel = age ?? UNKNOWN_AGE_DAYS;
  const maturityMult = 0.55 + (Math.min(Math.max(ageForModel, 0), 1095) / 1095) * 0.45;
  const breadthMult = Math.min(1.1, 1 + 0.02 * Math.max(0, p.chains.length - 1));
  const compsImplied = Math.exp(FIT_A_LN + FIT_B_LN * Math.log(p.tvl_usd)) * growthMult * maturityMult * breadthMult;
  const { odds, cohort, cohortOdds, peerOdds, catRate } = launchOdds(age, p);
  const expected = Math.max(1, Math.round(compsImplied * odds));
  return { compsImplied: Math.round(compsImplied), expected, odds, cohort, cohortOdds, peerOdds, catRate, growthPct, growthMult, maturityMult, breadthMult, age };
}

export function verdictFor(expectedValue: number): string {
  if (expectedValue >= 10_000_000) return "Farm";
  if (expectedValue >= 2_000_000) return "Watch";
  return "Skip";
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError("snapshot.json is not JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new SnapshotError("snapshot.json is not a JSON object");
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError("snapshot.json has no as_of date");
  if (typeof o.source !== "string") throw new SnapshotError("snapshot.json has no source");
  if (typeof o.floor_usd !== "number" || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError("snapshot.json has no floor_usd");
  if (!Array.isArray(o.protocols)) throw new SnapshotError("snapshot.json has no protocols array");
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== "string")) throw new SnapshotError("snapshot.json has no watchlist of slugs");
  const protocols = (o.protocols as unknown[]).map((v, i) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== "string" || typeof p.name !== "string" || typeof p.tvl_usd !== "number" || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === "string" ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === "string") : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === "number" && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === "number" && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === "string" ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === "string" ? p.gecko_id : null,
      symbol: typeof p.symbol === "string" ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(", ")}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return "all rows share the same implied value";
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
