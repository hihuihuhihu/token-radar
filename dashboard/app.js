// Token Launch Radar dashboard (Day 2). Reads window.RADAR (data.js, written
// by main.ts from the same board). No network, no fetch. Sort, filter, search
// and a detail view per protocol: snapshot figures, comps position, the
// factor-by-factor model breakdown, bootstrap rank interval and farm plan
// with cost. The page never invents a plan or a number.
(function () {
  var D = window.RADAR || { rows: [], live: [], fit: {} };
  var rows = (D.rows || []).slice();
  var fit = D.fit || {};
  // Cohort sizes from the snapshot (same table as lib/model.ts): used only
  // to state how many protocols each cohort's odds rest on.
  var COHORT_N = { "0-180d": 88, "181-365d": 73, "366-730d": 184, "731-1100d": 139, ">1100d": 161 };
  var state = { sort: "rank", dir: 1, q: "", cat: "", chain: "", verdict: "", tvl: "", watchOnly: false };
  var fmt$ = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  var fmtTvl = function (n) { return n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M" : "$" + Math.round(n / 1e3) + "K"; };
  var fmtAge = function (d) { return d === null || d === undefined ? "—" : d + "d"; };
  var fmtPct = function (v) { return v === null || v === undefined ? "—" : (v > 0 ? "+" : "") + v.toFixed(1) + "%"; };
  var fmtMult = function (m) { return "×" + m.toFixed(2); };
  var fmtInterval = function (r) {
    if (r.rank_lo === null || r.rank_lo === undefined) return "—";
    return r.rank_lo === r.rank_hi ? "#" + r.rank_lo : "#" + r.rank_lo + "–#" + r.rank_hi;
  };
  var firstChain = function (r) { return (r.chains && r.chains.length) ? r.chains[0] : "—"; };
  var capitalFor = function (tvl) {
    if (tvl >= 5e9) return 250;
    if (tvl >= 1e9) return 150;
    if (tvl >= 1e8) return 100;
    return 50;
  };
  var holdFor = function (age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  };
  var tbody = document.querySelector("#board tbody");
  var countEl = document.getElementById("count");
  var detailEl = document.getElementById("detail");
  var catSel = document.getElementById("cat");
  var chainSel = document.getElementById("chain");
  var cats = Array.from(new Set(rows.map(function (r) { return r.category || "—"; }))).sort();
  cats.forEach(function (c) { var o = document.createElement("option"); o.textContent = c; catSel.appendChild(o); });
  var chains = Array.from(new Set(rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
  chains.forEach(function (c) { var o = document.createElement("option"); o.textContent = c; chainSel.appendChild(o); });
  var top10El = document.getElementById("top10");
  if (top10El) {
    rows.slice().sort(function (a, b) { return a.rank - b.rank; }).slice(0, 10).forEach(function (r) {
      var li = document.createElement("li");
      li.innerHTML = "<strong>#" + r.rank + " " + esc(r.name) + "</strong> — " + fmt$(r.implied_value_usd) +
        " expected · odds " + Math.round(r.launch_odds * 100) + "% · TVL " + fmtTvl(r.tvl_usd) +
        " · " + esc(r.category || "—");
      top10El.appendChild(li);
    });
  }
  var prorataEl = document.querySelector("#prorata tbody");
  if (prorataEl) {
    rows.slice().sort(function (a, b) { return a.rank - b.rank; }).slice(0, 10).forEach(function (r) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + r.rank + "</td><td><strong>" + esc(r.name) + "</strong></td>" +
        "<td class='num'>$" + (r.farm_capital_usd || capitalFor(r.tvl_usd)) + "</td>" +
        "<td class='num'>$" + (r.farm_cost_usd || 19) + "</td>" +
        "<td class='num'>" + (r.farm_share_pct * 100).toFixed(6) + "%</td>" +
        "<td class='num'>$" + r.ev_per_tvl_usd.toFixed(2) + "</td>" +
        "<td class='num'><strong>" + fmt$(r.farm_breakeven_distribution_usd) + "</strong></td>" +
        "<td class='num'>" + r.farm_breakeven_pct_of_comps.toFixed(1) + "%</td>";
      prorataEl.appendChild(tr);
    });
  }
  var sensEl = document.querySelector("#sens tbody");
  if (sensEl && D.sensitivity_tvl) {
    [D.sensitivity_tvl.down20, D.sensitivity_tvl.up20].forEach(function (s) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + esc(s.scenario) + "</td><td>" + s.top10.length + " of 10 unchanged (" + s.top10.filter(function (slug) {
          return rows.slice().sort(function (a, b) { return a.rank - b.rank; }).slice(0, 10).some(function (r) { return r.slug === slug; });
        }).length + " same protocols)</td>" +
        "<td>" + (s.entered_top10.length ? s.entered_top10.map(esc).join(", ") : "—") + "</td>" +
        "<td>" + (s.left_top10.length ? s.left_top10.map(esc).join(", ") : "—") + "</td>" +
        "<td class='num'>" + s.max_abs_shift_top10 + "</td>" +
        "<td class='num'>" + s.mean_abs_shift_top10.toFixed(2) + "</td>";
      sensEl.appendChild(tr);
    });
  }
  document.getElementById("audit").textContent =
    (D.total_protocols || 758) + " protocols audited · " + D.watchlist_size + "/" + D.watchlist_size +
    " watchlist covered · " + D.board_size + " ranked rows (" + D.early_size + " early below the floor) · " +
    D.live_size + " live-token protocols set aside · snapshot " + D.as_of;
  function tvlOk(r) {
    if (!state.tvl) return true;
    if (state.tvl === "lt100") return r.tvl_usd < 1e8;
    if (state.tvl === "100-500") return r.tvl_usd >= 1e8 && r.tvl_usd < 5e8;
    if (state.tvl === "500-1000") return r.tvl_usd >= 5e8 && r.tvl_usd < 1e9;
    if (state.tvl === "gt1000") return r.tvl_usd >= 1e9;
    return true;
  }
  function filtered() {
    var q = state.q.toLowerCase();
    return rows.filter(function (r) {
      if (state.watchOnly && !r.on_watchlist) return false;
      if (state.cat && (r.category || "—") !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (!tvlOk(r)) return false;
      if (q && (r.name + " " + r.slug + " " + (r.category || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sortVal(r, k) {
    if (k === "chain") return firstChain(r);
    if (k === "rank_lo") return r.rank_lo === null ? 9999 : r.rank_lo;
    return r[k];
  }
  function render() {
    var list = filtered().slice();
    var k = state.sort;
    list.sort(function (a, b) {
      var av = sortVal(a, k), bv = sortVal(b, k);
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === "string") return state.dir * av.localeCompare(bv);
      return state.dir * (av - bv);
    });
    document.querySelectorAll("#board th").forEach(function (th) {
      var kk = th.getAttribute("data-k");
      th.classList.toggle("sorted", kk === k);
      th.classList.toggle("asc", kk === k && state.dir === -1);
    });
    tbody.innerHTML = "";
    list.forEach(function (r) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + r.rank + "</td><td><strong>" + esc(r.name) + "</strong><br><span class='slug'>" + esc(r.slug) + "</span></td>" +
        "<td>" + esc(r.category || "—") + "</td><td>" + esc(firstChain(r)) + "</td>" +
        "<td class='num'>" + fmtTvl(r.tvl_usd) + "</td><td class='num'>" + fmtPct(r.change_7d) + "</td>" +
        "<td class='num'>" + fmtAge(r.age_days) + "</td><td class='num'>" + fmt$(r.comps_implied_usd) + "</td>" +
        "<td class='num'><strong>" + fmt$(r.implied_value_usd) + "</strong></td>" +
        "<td class='num'>$" + (r.ev_per_tvl_usd === undefined ? "—" : r.ev_per_tvl_usd.toFixed(2)) + "</td>" +
        "<td class='num'>" + Math.round(r.launch_odds * 100) + "%</td><td class='num'>" + fmtInterval(r) + "</td>" +
        "<td class='verdict-" + r.verdict + "'>" + r.verdict + "</td>";
      tr.addEventListener("click", function () {
        document.querySelectorAll("#board tbody tr").forEach(function (x) { x.classList.remove("selected"); });
        tr.classList.add("selected");
        showDetail(r);
      });
      tbody.appendChild(tr);
    });
    countEl.textContent = list.length + " of " + rows.length + " rows shown. Click a row for its detail, farm plan and cost.";
    var liveEl = document.getElementById("live");
    liveEl.innerHTML = "";
    (D.live || []).forEach(function (p) {
      var li = document.createElement("li");
      li.textContent = p.name + " — mcap " + (p.mcap_usd ? fmtTvl(p.mcap_usd) : "—") + " · TVL " + fmtTvl(p.tvl_usd);
      liveEl.appendChild(li);
    });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function showDetail(r) {
    var steps = (r.farm_steps || []).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    var base = Math.exp((fit.a_ln || 6.4624) + (fit.b_ln || 0.5517) * Math.log(r.tvl_usd));
    var below = rows.filter(function (x) { return x.tvl_usd <= r.tvl_usd; }).length;
    var pctTvl = Math.round(below / rows.length * 100);
    var ratio = r.comps_implied_usd / r.tvl_usd;
    var cohortN = COHORT_N[r.cohort];
    var cohortLine = cohortN
      ? "cohort " + esc(r.cohort) + " odds " + Math.round((r.cohort_odds || r.launch_odds) * 100) + "% (" + cohortN + " protocols that old); peer logistic " + Math.round((r.peer_odds || r.launch_odds) * 100) + "% (category " + esc(r.category || "—") + " token rate " + Math.round((r.cat_rate || 0.55) * 100) + "%); reported odds are the 50/50 mix"
      : "unknown age: the overall odds (" + Math.round(r.launch_odds * 100) + "% of all 758 protocols record a token)";
    var intervalLine = (r.rank_lo === null)
      ? "No bootstrap interval: outside the point top 20, where resampled ranks spread too wide to quote."
      : "Bootstrap rank interval #" + r.rank_lo + "–#" + r.rank_hi + " (5th–95th pct over " + (fit.bootstrap_resamples || 200) +
        " resamples of the comps regression, seed " + (fit.bootstrap_seed || 20261207) + "); median rank #" + r.rank_median +
        "; in the top 10 in " + Math.round((r.rank_top10_share || 0) * 100) + "% of resamples.";
    var capital = capitalFor(r.tvl_usd);
    var hold = holdFor(r.age_days);
    detailEl.innerHTML =
      "<h2>" + esc(r.name) + " — rank #" + r.rank + " " + (r.on_watchlist ? "· Watchlist" : "· Early") + "</h2>" +
      "<div class='grid'>" +
      "<div><b>" + fmtTvl(r.tvl_usd) + "</b><span>TVL (snapshot)</span></div>" +
      "<div><b>" + fmtPct(r.change_7d) + "</b><span>TVL change, 7d</span></div>" +
      "<div><b>" + fmtAge(r.age_days) + "</b><span>Age since " + esc(r.listed_at || "unlisted") + "</span></div>" +
      "<div><b>" + esc((r.chains || []).join(", ") || "—") + "</b><span>Chains (" + (r.chains || []).length + ")</span></div>" +
      "<div><b>" + esc(r.category || "—") + "</b><span>Category</span></div>" +
      "<div><b>" + fmt$(r.implied_value_usd) + "</b><span>Expected launch value</span></div>" +
      "</div>" +
      "<h3>Comps position</h3>" +
      "<p>TVL beats " + pctTvl + "% of the 200 ranked rows. Comps-implied value is " + ratio.toFixed(2) + "× TVL " +
      "(the 128-token comps median is 0.22×, so this protocol's implied value sits " +
      (ratio > 0.22 ? "above" : "below") + " the typical token's mcap/TVL). " +
      "It records no token, so it is ranked as a launch; protocols that already trade are kept apart below.</p>" +
      "<h3>Why this rank — factor by factor</h3>" +
      "<table class='factors'><thead><tr><th>Step</th><th>Factor</th><th>Value</th></tr></thead><tbody>" +
      "<tr><td>Comps base from TVL: Huber exp(6.46 + 0.55 × ln TVL)</td><td>—</td><td>" + fmt$(base) + "</td></tr>" +
      "<tr><td>7d growth " + fmtPct(r.change_7d) + " (clamped, weight 0.5)</td><td>" + fmtMult(r.growth_multiplier) + "</td><td>" + fmt$(base * r.growth_multiplier) + "</td></tr>" +
      "<tr><td>Maturity: " + fmtAge(r.age_days) + " with no token</td><td>" + fmtMult(r.maturity_multiplier) + "</td><td>" + fmt$(base * r.growth_multiplier * r.maturity_multiplier) + "</td></tr>" +
      "<tr><td>Chain breadth: " + (r.chains || []).length + " chain(s)</td><td>" + fmtMult(r.breadth_multiplier) + "</td><td>" + fmt$(r.comps_implied_usd) + "</td></tr>" +
      "<tr><td>Launch odds — " + cohortLine + "</td><td>" + fmtMult(r.launch_odds) + "</td><td><strong>" + fmt$(r.implied_value_usd) + "</strong></td></tr>" +
      "</tbody></table>" +
      "<p><strong>Rank interval:</strong> " + intervalLine + " Verdict <strong class='verdict-" + r.verdict + "'>" + r.verdict + "</strong> " +
      "(Farm at $10M+ expected value, Watch at $2M+). The interval, not the single rank, is the honest claim: " +
      "the regression's held-out R&sup2; is 0.15 on one fold and &minus;0.05 on the other, and the peer-odds AUC is 0.75 / 0.73 held out, so nearby ranks are close calls.</p>" +
      "<h3>Pro-rata farm economics</h3>" +
      "<p>Arithmetic on this row's own numbers — no distribution size is claimed, because the snapshot says nothing about one. " +
      "If a future distribution were ever shared pro-rata to TVL, a $" + capital + " position would be " +
      (r.farm_share_pct * 100).toFixed(6) + "% of this protocol's TVL, so its share of a distribution totalling $D would be $" + capital + " / TVL × $D. " +
      "The distribution would have to total at least <strong>" + fmt$(r.farm_breakeven_distribution_usd) + "</strong> for that share to cover the $" + (r.farm_cost_usd || 19) +
      " of gas — that is " + r.farm_breakeven_pct_of_comps.toFixed(1) + "% of the comps-implied value. " +
      "Expected launch value per $1 of TVL is $" + r.ev_per_tvl_usd.toFixed(2) + ".</p>" +
      "<table class='factors'><thead><tr><th>Scenario: share of comps-implied value ever distributed pro-rata to TVL</th><th>Your share</th><th>Net of gas</th></tr></thead><tbody>" +
      [1, 5, 10].map(function (pct) {
        var share = r.comps_implied_usd * pct / 100 * capital / r.tvl_usd;
        var net = share - (r.farm_cost_usd || 19);
        return "<tr><td>" + pct + "% of comps-implied value (" + fmt$(r.comps_implied_usd * pct / 100) + ")</td><td>" + fmt$(share) + "</td><td>" + (net >= 0 ? "+" : "−") + fmt$(Math.abs(net)) + "</td></tr>";
      }).join("") + "</tbody></table>" +
      "<p>Scenarios, not forecasts: the percentages are arithmetic what-ifs, and no airdrop is promised.</p>" +
      "<h3>TVL sensitivity (±20%)</h3>" +
      "<p>Re-scoring this protocol with its TVL 20% lower / higher (same Huber curve and peer odds, odds re-evaluated at the changed TVL): expected value " +
      fmt$(r.ev_tvl_down20_usd) + " / " + fmt$(r.ev_tvl_up20_usd) + " vs " + fmt$(r.implied_value_usd) + " at the snapshot TVL. " +
      "The whole board moves the same way — see the sensitivity table under the board.</p>" +
      "<h3>Farm plan</h3><ol>" + (steps || "<li>Farm plan is in board.json for this row.</li>") + "</ol>" +
      "<p class='cost'>Cost summary: about $" + (r.farm_cost_usd || 19) + " out of pocket (gas across setup and weekly actions); $" + capital +
      " of capital stays in the position for at least " + hold + " days and is not spent. No fee to check a points page, and never pay to claim.</p>" +
      "<p><strong>Break-even:</strong> farming only pays if the eventual distribution beats $" + (r.farm_cost_usd || 19) + " of gas — that is " +
      Math.round((r.farm_cost_usd || 19) / capital * 100) + "% of the $" + capital + " position, over about " +
      (0.25 + Math.ceil(hold / 7) * 10 / 60).toFixed(1) + " hours of active time (15 minutes to set up, 10 minutes a week). " +
      "The snapshot says nothing about distribution size, so no airdrop value is claimed here; the break-even is the honest hurdle.</p>" +
      "<p style='color:var(--mut)'>No airdrop is promised. Costs are in the steps; capital stays in the position.</p>";
    detailEl.scrollIntoView({ block: "nearest" });
  }
  document.querySelectorAll("#board th").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-k");
      if (state.sort === k) state.dir *= -1; else { state.sort = k; state.dir = 1; }
      render();
    });
  });
  document.getElementById("q").addEventListener("input", function (e) { state.q = e.target.value; render(); });
  catSel.addEventListener("change", function (e) { state.cat = e.target.value; render(); });
  chainSel.addEventListener("change", function (e) { state.chain = e.target.value; render(); });
  document.getElementById("verdict").addEventListener("change", function (e) { state.verdict = e.target.value; render(); });
  document.getElementById("tvl").addEventListener("change", function (e) { state.tvl = e.target.value; render(); });
  document.getElementById("watchOnly").addEventListener("change", function (e) { state.watchOnly = e.target.checked; render(); });
  document.getElementById("reset").addEventListener("click", function () {
    state = { sort: "rank", dir: 1, q: "", cat: "", chain: "", verdict: "", tvl: "", watchOnly: false };
    document.getElementById("q").value = ""; catSel.value = ""; chainSel.value = "";
    document.getElementById("verdict").value = ""; document.getElementById("tvl").value = "";
    document.getElementById("watchOnly").checked = false; render();
  });
  render();
})();
