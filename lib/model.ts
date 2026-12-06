// Token Launch Radar — model radar-2, fitted from the sealed snapshot itself.
// Owner: GitHub hihuihuhihu / make.fun @bulu-kuduk. Payout wallet in .makefun/owner.json.
//
// Fit (recomputed in this session from snapshot.json, see work/validate_day2.py
// and work/validation-day2.json — same numbers as Day 1 to 4 decimals):
//   comps = 128 token protocols with mcap_usd > 0 and tvl_usd > 0
//   log(mcap) = 6.9646 + 0.5223 * log(TVL)   (natural log), R2 = 0.194, MAE_log = 1.57
//   mcap/TVL median = 0.223 (p25 0.048, p75 1.057).
//
// Day 2 validation (all from the same snapshot, deterministic splits):
//   held-out 80/20 fold A (every 5th slug, offset 4): train a=6.8084 b=0.5281,
//     test R2 = 0.151, MAE_log = 1.38 (Day 1 repeat, reproduced exactly).
//   held-out 80/20 fold B (every 5th slug, offset 0): train a=6.8950 b=0.5101,
//     test R2 = -0.081, MAE_log = 2.06. Negative: fold B holds the extreme
//     small-TVL / huge-mcap outliers (rain mcap/TVL 400x, nexo 69x,
//     bitway-earn 36x, aave-v2 19x), so a TVL-only line cannot beat the test
//     mean there. The model is noisy and fold-dependent — stated openly.
//   leave-one-category-out (9 categories with >= 5 comps, 83 pooled OOF
//     predictions): R2 = 0.266, MAE_log = 1.60. Slopes stay 0.47-0.53 when
//     any one category is removed, so the slope is stable even though the
//     level is noisy.
//   launch-odds AUC (cohort odds as the score, has-token as the label):
//     full in-sample 0.693; fold A test 0.681 (Brier 0.219); fold B test
//     0.637 (Brier 0.238); LOCO pooled 0.635 (Brier 0.228). Age separates
//     token from pre-token protocols modestly, not decisively.
//   bootstrap rank intervals: 200 resamples of the 128 comps with
//     replacement (seed 20261207), refit and re-rank the 200-row board each
//     time; interval = 5th-95th percentile of the resampled rank. Top 4 are
//     pinned ([1-1] to [4-4]); ranks 5-9 move by at most 2; rank 10
//     (lightning-network) is [10-11] and in the top 10 in only 61% of
//     resamples; ranks 11-20 widen (e.g. marginfi-lending [13-26]).
//   sensitivity: growth weight 0.5 +/-20% (0.4 / 0.6) moves no top-10 rank;
//     maturity correction +/-20% moves at most 1 rank (maturity +20% swaps
//     lightning-network, 10 -> 12, for flux-finance); both +20% the same
//     single swap. The top 10 is robust to the correction weights; its
//     uncertainty is the regression noise above, not the weights.
//
// Launch odds = share of protocols in an age cohort that already record a
// token (gecko_id or symbol present). Age buckets from listed_at vs as_of:
//   0-180d 0.261 (n=88) | 181-365d 0.397 (n=73) | 366-730d 0.386 (n=184)
//   731-1100d 0.554 (n=139) | >1100d 0.789 (n=161) | overall 0.549 (n=758)
// Unknown listed_at uses the overall 0.549, NOT the unknown-age bucket
// (0.788), because missing listed_at is not evidence of age.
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

export const MODEL_VERSION = "radar-2";
export const FIT_A_LN = 6.9646;
export const FIT_B_LN = 0.5223;
export const FIT_R2 = 0.194;
export const FIT_MAE_LOG = 1.572;
export const FIT_HELDOUT_R2 = 0.151;
export const FIT_HELDOUT_MAE = 1.377;
export const FIT_HELDOUT2_R2 = -0.081;
export const FIT_HELDOUT2_MAE = 2.062;
export const FIT_LOCO_R2 = 0.266;
export const FIT_LOCO_MAE = 1.602;
export const FIT_AUC_FULL = 0.693;
export const FIT_AUC_SPLIT_A = 0.681;
export const FIT_AUC_SPLIT_B = 0.637;
export const FIT_AUC_LOCO = 0.635;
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
  "steakhouse-financial": { lo: 1, hi: 1, median: 1, shareTop10: 1 },
  gauntlet: { lo: 2, hi: 2, median: 2, shareTop10: 1 },
  veda: { lo: 3, hi: 3, median: 3, shareTop10: 1 },
  usdd: { lo: 4, hi: 4, median: 4, shareTop10: 1 },
  upshift: { lo: 5, hi: 6, median: 5, shareTop10: 1 },
  lofty: { lo: 4, hi: 8, median: 6, shareTop10: 1 },
  symbiotic: { lo: 6, hi: 7, median: 7, shareTop10: 1 },
  "plume-vaults": { lo: 7, hi: 8, median: 8, shareTop10: 1 },
  "hive-protocol": { lo: 9, hi: 9, median: 9, shareTop10: 1 },
  "lightning-network": { lo: 10, hi: 11, median: 10, shareTop10: 0.61 },
  opentrade: { lo: 11, hi: 12, median: 12, shareTop10: 0 },
  onre: { lo: 11, hi: 13, median: 12, shareTop10: 0.04 },
  "flux-finance": { lo: 10, hi: 16, median: 13, shareTop10: 0.34 },
  rockawayx: { lo: 13, hi: 17, median: 14, shareTop10: 0 },
  hyperithm: { lo: 14, hi: 15, median: 14, shareTop10: 0 },
  "k3-capital": { lo: 15, hi: 18, median: 16, shareTop10: 0 },
  lagoon: { lo: 17, hi: 19, median: 17, shareTop10: 0 },
  clearstar: { lo: 18, hi: 22, median: 18, shareTop10: 0 },
  b14g: { lo: 19, hi: 25, median: 20, shareTop10: 0 },
  "marginfi-lending": { lo: 13, hi: 26, median: 19, shareTop10: 0 },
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
  rank_lo: number | null;
  rank_hi: number | null;
  rank_median: number | null;
  rank_top10_share: number | null;
  verdict: string;
  farm_steps: string[];
  farm_cost_usd: number;
  on_watchlist: boolean;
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

export function launchOdds(age: number | null): { odds: number; cohort: string } {
  const c = cohortForAge(age);
  if (c === null) return { odds: OVERALL_ODDS, cohort: "unknown-age (overall)" };
  return { odds: c.odds, cohort: c.label };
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
  const { odds, cohort } = launchOdds(age);
  const expected = Math.max(1, Math.round(compsImplied * odds));
  return { compsImplied: Math.round(compsImplied), expected, odds, cohort, growthPct, growthMult, maturityMult, breadthMult, age };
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
