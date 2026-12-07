// Token Launch Radar — entrypoint (Node 22, standard library only).
// Owner: GitHub hihuihuhihu / make.fun @bulu-kuduk. Payout: .makefun/owner.json.
//
// Reads the sealed snapshot, scores every rankable pre-token protocol with
// the fitted model in lib/model.ts, ranks by expected launch value, writes
// /output/board.json, /output/data.js, copies dashboard/ and screenshots/,
// and writes /output/dossier.json with the vendored make.fun library.
// Board: all 40 watchlist rows + the 160 highest-expected-value early rows
// below the floor (200 rows). Deterministic: no clock, no randomness;
// ties break by slug ascending, so two runs are byte-identical.
//
// Outside the grader: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { isRankable, typeLabel } from "./lib/classify.ts";
import { capitalFor, farmCostUsd, farmSteps, stepText } from "./lib/farm.ts";
import {
  boardIssue,
  dataScript,
  parseSnapshot,
  rankIntervalFor,
  scoreProtocol,
  verdictFor,
  BOOTSTRAP_RESAMPLES,
  BOOTSTRAP_SEED,
  FIT_A_LN,
  FIT_AUC_FULL,
  FIT_AUC_LOCO,
  FIT_AUC_SPLIT_A,
  FIT_AUC_SPLIT_B,
  FIT_B_LN,
  FIT_BRIER_SPLIT_A,
  FIT_BRIER_SPLIT_B,
  FIT_CV5_MAE,
  FIT_CV5_R2,
  FIT_HELDOUT2_MAE,
  FIT_HELDOUT2_R2,
  FIT_HELDOUT_MAE,
  FIT_HELDOUT_R2,
  FIT_LOCO_MAE,
  FIT_LOCO_R2,
  FIT_MAE_LOG,
  FIT_N_COMPS,
  FIT_R2,
  MODEL_VERSION,
  type BoardRow,
  type LiveRow,
  type RadarData,
  type RadarRow,
  type Snapshot,
  type TvlSensitivity,
} from "./lib/model.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg("input", "/input");
const inputFile = inputArg.endsWith(".json") ? inputArg : join(inputArg, "snapshot.json");
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const out = arg("output", process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

const snapshot: Snapshot = parseSnapshot(readFileSync(inputFile, "utf8"));
const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));

// Watchlist first (all 40, regardless of expected value), then the best early rows.
const chosen = new Map<string, (typeof snapshot.protocols)[number]>();
for (const slug of snapshot.watchlist) {
  const p = index.get(slug);
  if (p !== undefined) chosen.set(slug, p);
}
const scoredEarly = snapshot.protocols
  .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
  .map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of) }))
  .sort((a, b) => b.s.expected - a.s.expected || (a.p.slug < b.p.slug ? -1 : 1))
  .slice(0, 160);
for (const { p } of scoredEarly) chosen.set(p.slug, p);

const scored = [...chosen.values()].map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of) }));
scored.sort((a, b) => b.s.expected - a.s.expected || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

const board: BoardRow[] = scored.map((item, i) => {
  const { p, s } = item;
  const steps = farmSteps(p, s.age).map(stepText);
  const iv = rankIntervalFor(p.slug);
  return {
    rank: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: "pre-token",
    age_days: s.age,
    implied_value_usd: s.expected,
    model: {
      comps_implied_usd: s.compsImplied,
      launch_odds: Math.round(s.odds * 1000) / 1000,
      cohort: s.cohort,
      cohort_odds: Math.round(s.cohortOdds * 1000) / 1000,
      peer_odds: Math.round(s.peerOdds * 1000) / 1000,
      cat_rate: Math.round(s.catRate * 1000) / 1000,
      growth_pct: s.growthPct,
      growth_multiplier: Math.round(s.growthMult * 1e4) / 1e4,
      maturity_multiplier: Math.round(s.maturityMult * 1e4) / 1e4,
      breadth_multiplier: Math.round(s.breadthMult * 1e4) / 1e4,
      age_days: s.age,
      rank_interval_lo: iv === null ? null : iv.lo,
      rank_interval_hi: iv === null ? null : iv.hi,
      rank_interval_median: iv === null ? null : iv.median,
      rank_interval_top10_share: iv === null ? null : iv.shareTop10,
    },
    farm_steps: steps,
  };
});

const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: board refused: ${issue}\n`);
  process.exit(1);
}

const live: LiveRow[] = snapshot.protocols
  .filter((p) => !(p.mcap_usd === null && p.gecko_id === null && p.symbol === null) && p.category !== "CEX")
  .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
  .slice(0, 24)
  .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));

// TVL sensitivity (radar-5): re-score every board protocol with its TVL
// moved ±20% under the UNCHANGED radar-4 fit (scoreProtocol re-evaluates the
// peer odds at the changed TVL too) and compare the resulting top 10 with
// the point top 10. Pure arithmetic on the existing model — no refit, no new
// feature. (Day 2's sensitivity covered growth weight and maturity ±20% on
// the OLS fit; TVL ±20% was not run then, so it is computed here, fresh,
// under the current fit.)
const pointTop10 = new Set(scored.slice(0, 10).map(({ p }) => p.slug));
function tvlSensitivity(factor: number, scenario: string): TvlSensitivity {
  const rescored = scored
    .map(({ p }) => ({ slug: p.slug, expected: scoreProtocol({ ...p, tvl_usd: p.tvl_usd * factor }, snapshot.as_of).expected }))
    .sort((a, b) => b.expected - a.expected || (a.slug < b.slug ? -1 : 1));
  const top10 = rescored.slice(0, 10).map((r) => r.slug);
  const top10Set = new Set(top10);
  const rankOf = new Map(rescored.map((r, i) => [r.slug, i + 1]));
  const shifts = [...pointTop10].map((s) => Math.abs((rankOf.get(s) ?? 999) - (scored.findIndex(({ p }) => p.slug === s) + 1)));
  return {
    scenario,
    top10,
    entered_top10: top10.filter((s) => !pointTop10.has(s)),
    left_top10: [...pointTop10].filter((s) => !top10Set.has(s)),
    max_abs_shift_top10: Math.max(...shifts),
    mean_abs_shift_top10: Math.round((shifts.reduce((a, b) => a + b, 0) / shifts.length) * 100) / 100,
  };
}
const sensitivityTvl = { down20: tvlSensitivity(0.8, "TVL −20%"), up20: tvlSensitivity(1.2, "TVL +20%") };

const radar: RadarData = {
  as_of: snapshot.as_of,
  source: snapshot.source,
  floor_usd: snapshot.floor_usd,
  model_version: MODEL_VERSION,
  fit: {
    a_ln: FIT_A_LN,
    b_ln: FIT_B_LN,
    r2: FIT_R2,
    mae_log: FIT_MAE_LOG,
    heldout_r2: FIT_HELDOUT_R2,
    heldout_mae: FIT_HELDOUT_MAE,
    heldout2_r2: FIT_HELDOUT2_R2,
    heldout2_mae: FIT_HELDOUT2_MAE,
    loco_r2: FIT_LOCO_R2,
    loco_mae: FIT_LOCO_MAE,
    auc_full: FIT_AUC_FULL,
    auc_split_a: FIT_AUC_SPLIT_A,
    auc_split_b: FIT_AUC_SPLIT_B,
    auc_loco: FIT_AUC_LOCO,
    brier_split_a: FIT_BRIER_SPLIT_A,
    brier_split_b: FIT_BRIER_SPLIT_B,
    cv5_r2: FIT_CV5_R2,
    cv5_mae: FIT_CV5_MAE,
    n_comps: FIT_N_COMPS,
    bootstrap_seed: BOOTSTRAP_SEED,
    bootstrap_resamples: BOOTSTRAP_RESAMPLES,
  },
  total_protocols: snapshot.protocols.length,
  watchlist_size: snapshot.watchlist.length,
  watchlist: snapshot.watchlist,
  board_size: board.length,
  early_size: board.length - snapshot.watchlist.length,
  live_size: live.length,
  sensitivity_tvl: sensitivityTvl,
  rows: board.map((r): RadarRow => {
    const capital = capitalFor(index.get(r.slug)!);
    const cost = farmCostUsd(index.get(r.slug)!);
    const share = capital / r.tvl_usd;
    const breakeven = Math.round((cost * r.tvl_usd) / capital);
    return {
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    mcap_usd: r.mcap_usd,
    listed_at: r.listed_at,
    age_days: r.age_days,
    implied_value_usd: r.implied_value_usd,
    comps_implied_usd: r.model.comps_implied_usd,
    growth_multiplier: r.model.growth_multiplier,
    maturity_multiplier: r.model.maturity_multiplier,
    breadth_multiplier: r.model.breadth_multiplier,
    launch_odds: r.model.launch_odds,
    cohort: r.model.cohort,
    cohort_odds: r.model.cohort_odds,
    peer_odds: r.model.peer_odds,
    cat_rate: r.model.cat_rate,
    rank_lo: r.model.rank_interval_lo,
    rank_hi: r.model.rank_interval_hi,
    rank_median: r.model.rank_interval_median,
    rank_top10_share: r.model.rank_interval_top10_share,
    verdict: verdictFor(r.implied_value_usd),
    farm_steps: r.farm_steps,
    farm_cost_usd: cost,
    on_watchlist: snapshot.watchlist.includes(r.slug),
    farm_capital_usd: capital,
    farm_share_pct: Math.round(share * 1e8) / 1e8,
    farm_breakeven_distribution_usd: breakeven,
    farm_breakeven_pct_of_comps: Math.round((breakeven / r.model.comps_implied_usd) * 1000) / 10,
    ev_per_tvl_usd: Math.round((r.implied_value_usd / r.tvl_usd) * 1e4) / 1e4,
    ev_tvl_down20_usd: scoreProtocol({ ...index.get(r.slug)!, tvl_usd: r.tvl_usd * 0.8 }, snapshot.as_of).expected,
    ev_tvl_up20_usd: scoreProtocol({ ...index.get(r.slug)!, tvl_usd: r.tvl_usd * 1.2 }, snapshot.as_of).expected,
    };
  }),
  live,
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "board.json"), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, "data.js"), dataScript(radar));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith(".")) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, "dashboard"), join(out, "dashboard"));
const shots = copyFiles(join(here, "screenshots"), join(out, "screenshots"));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} images: hand in 3 (board, detail, filtered). Regenerate on Day 4.\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: bad name\n`);
    process.exit(1);
  }
}

writeFileSync(join(out, "dossier.json"), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: model ${MODEL_VERSION} log(mcap)=${FIT_A_LN}+${FIT_B_LN}*log(TVL) R2=${FIT_R2} MAE_log=${FIT_MAE_LOG} held-out R2=${FIT_HELDOUT_R2}/${FIT_HELDOUT2_R2} LOCO R2=${FIT_LOCO_R2} AUC=${FIT_AUC_FULL} bootstrap ${BOOTSTRAP_RESAMPLES}x seed ${BOOTSTRAP_SEED}\n` +
    `token radar: wrote ${join(out, "board.json")}, ${join(out, "data.js")}, ${join(out, "dashboard")}, ${join(out, "screenshots")} (${shots.length} images) and ${join(out, "dossier.json")}\n`,
);
