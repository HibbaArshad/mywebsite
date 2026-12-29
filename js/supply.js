// Supply chain and inventory models. Pure functions, tested in tests/supply.test.js. In the browser: window.Supply.
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.Calc, { sum, mean, sd, normCdf, normInv, normPdf } = C;
  const loss = z => normPdf(z) - z * (1 - normCdf(z));                        // standard normal loss function

  // ---------- Continuous review (Q, R) model ----------
  // p: d, sd (per day), lead, leadSd (days), D (per year), K (per order), h (per unit and year), pen (per unit short), c (unit cost)
  const leadDemand = p => ({ mu: p.d * p.lead, sigma: Math.sqrt(p.lead * p.sd ** 2 + p.d ** 2 * p.leadSd ** 2) });
  function qrCost(p, Q, R) {
    const { mu, sigma } = leadDemand(p), z = sigma ? (R - mu) / sigma : R >= mu ? Infinity : -Infinity, short = sigma ? sigma * loss(z) : Math.max(0, mu - R), average = Math.max(0, Q / 2 + R - mu);
    const ordering = p.D * p.K / Q, holding = p.h * average, shortage = p.pen * p.D / Q * short;
    return { ordering, holding, shortage, total: ordering + holding + shortage, short, average, invest: average * p.c, service: sigma ? normCdf(z) : R >= mu ? 1 : 0, fill: Math.max(0, 1 - short / Q), turnover: average ? p.D / average : null };
  }
  // limits: service (minimum cycle service), budget (average stock value), space (largest possible stock, Q + R), moq.
  function allowed(p, Q, R, lim = {}) {
    const r = qrCost(p, Q, R), e = 1e-7, why = [];
    if (r.service < (lim.service ?? 0) - 1e-6) why.push('service level'); if (lim.budget != null && r.invest > lim.budget * (1 + e)) why.push('budget'); if (lim.space != null && Q + R > lim.space + e) why.push('warehouse space'); if (Q < (lim.moq ?? 1) - e) why.push('minimum order'); if (R < -e) why.push('negative reorder point');
    return why;
  }
  // For a fixed Q the cost is convex in R, so its best whole R is next to the critical-ratio point, moved inside the allowed range.
  function bestR(p, Q, lim) {
    const { mu, sigma } = leadDemand(p), a = Math.max(0, sigma && lim.service ? Math.ceil(mu + normInv(lim.service) * sigma - 1e-6) : Math.ceil(lim.service ? mu - 1e-9 : 0));
    let b = Infinity; if (lim.budget != null) b = Math.min(b, Math.floor(lim.budget / p.c - Q / 2 + mu + 1e-9)); if (lim.space != null) b = Math.min(b, Math.floor(lim.space - Q + 1e-9)); if (b < a) return null;
    const risk = p.pen > 0 ? p.h * Q / (p.pen * p.D) : 1, free = !sigma ? mu : risk >= 1 ? Math.max(0, mu - Q / 2) : mu + normInv(1 - risk) * sigma;
    let best = null; for (const r of [Math.floor(free), Math.ceil(free), a, b]) { const R = Math.min(b, Math.max(a, r)); if (!Number.isFinite(R)) continue; const t = qrCost(p, Q, R).total; if (!best || t < best.total) best = { Q, R, total: t }; } return best;
  }
  // Searches every whole order size up to a safe upper bound (in steps for very large ranges, then every unit near the best).
  function optimizeQR(p, lim = {}) {
    const lo = Math.max(1, Math.ceil(lim.moq ?? 1)), e = Math.sqrt(2 * p.D * p.K / p.h), { sigma } = leadDemand(p), hi = Math.ceil(Math.max(lo + 1, 4 * e + 6 * sigma + 10, lo * 1.5)), step = Math.max(1, Math.floor((hi - lo) / 6000)); let best = null, tried = 0;
    const scan = (a, b, s) => { for (let Q = a; Q <= b; Q += s) { tried++; const r = bestR(p, Q, lim); if (r && (!best || r.total < best.total - 1e-9)) best = r; } }; scan(lo, hi, step); if (best && step > 1) scan(Math.max(lo, best.Q - step), best.Q + step, 1);
    return best ? { ...best, ...qrCost(p, best.Q, best.R), tried } : { infeasible: true, tried };
  }
  // Reference: the two first-order conditions solved by repeated substitution, without limits or rounding.
  function referenceQR(p) { const r = C.bestPolicy({ demand: p.D / 365, demandSd: 0, lead: 0, leadSd: 0, orderCost: p.K, holding: p.h, shortage: p.pen }); const { mu, sigma } = leadDemand(p); let Q = r.quantity, R = mu; for (let i = 0; i < 300; i++) { const risk = Math.min(.9999, p.h * Q / (p.pen * p.D)), z = sigma ? normInv(1 - risk) : 0; R = mu + z * sigma; const n = Math.sqrt(2 * p.D * (p.K + p.pen * sigma * loss(z)) / p.h); if (Math.abs(n - Q) < 1e-10) break; Q = n; } return { Q, R, total: qrCost(p, Q, R).total }; }

  // ---------- Random demand and lead time ----------
  // Gamma draws match a given mean and SD and are never negative (Marsaglia and Tsang).
  function gamma(r, m, s) {
    if (!(m > 0)) return 0; if (!(s > 0)) return m; const k = (m / s) ** 2, scale = s * s / m, a = k < 1 ? k + 1 : k, d = a - 1 / 3, c = 1 / Math.sqrt(9 * d); let v, x;
    for (;;) { do { x = C.normal(r); v = 1 + c * x; } while (v <= 0); v = v ** 3; const u = 1 - r(); if (Math.log(u) < x * x / 2 + d - d * v + d * Math.log(v)) break; } return d * v * scale * (k < 1 ? (1 - r()) ** (1 / k) : 1);
  }
  // Daily demand in whole units. Fractions are carried to the next day, so the average is kept.
  function demandPath(p, days, r) { let carry = 0; return Array.from({ length: days }, (_, i) => { const t = i + 1, f = (1 + (p.season || 0) * Math.sin(2 * Math.PI * t / 365)) * (p.surge && t >= p.surgeDay && t < p.surgeDay + p.surgeDays ? 1 + p.surge : 1), x = gamma(r, p.d * f, p.sd * f) + carry, q = Math.max(0, Math.round(x)); carry = x - q; return q; }); }

  // ---------- Day-by-day policy simulation ----------
  // policy: {type: 'QR', Q, R} order Q when position <= R | {type: 'sS', s, S} order up to S when position <= s
  //         {type: 'TS', T, S} every T days order up to S | {type: 'base', S} every day order up to S
  // Each day: receive, serve waiting orders, meet demand, then review the inventory position (on hand + on order - backorders).
  // An order placed on day t with lead time L arrives at the start of day t + L + 1, so it must cover L days of demand.
  function runPolicy(p, policy, { days = 365, seed = 1, lost = false, start = null, demand = null } = {}) {
    const rd = C.rng(seed * 7919 + 1), rl = C.rng(seed * 104729 + 3), dem = demand || demandPath(p, days, rd), open = [], rows = []; const S0 = policy.type === 'QR' ? policy.R + policy.Q : policy.S;
    let hand = Math.round(start ?? S0), back = 0, orders = 0, held = 0, asked = 0, now = 0, shortDays = 0, cycles = 0, good = 0, dry = false, bought = 0, waiting = 0; const first = hand;
    for (let t = 1; t <= days; t++) {
      let got = 0; for (let i = open.length - 1; i >= 0; i--) if (open[i].day <= t) { got += open[i].q; open.splice(i, 1); } if (got) { cycles++; if (!dry) good++; dry = false; }
      hand += got; const old = Math.min(back, hand); hand -= old; back -= old; const want = dem[t - 1], meet = Math.min(want, hand), miss = want - meet; hand -= meet; if (!lost) back += miss; asked += want; now += meet; if (miss > 0) { shortDays++; dry = true; }
      const position = hand - back + sum(open.map(o => o.q)); let q = 0;
      if (policy.type === 'QR') { if (position <= policy.R) q = policy.Q * Math.max(1, Math.floor((policy.R - position) / policy.Q) + 1); } else if (policy.type === 'sS') { if (position <= policy.s) q = policy.S - position; } else if (policy.type === 'TS') { if ((t - 1) % policy.T === 0) q = policy.S - position; } else q = policy.S - position;
      q = Math.max(0, Math.round(q)); if (q > 0) { orders++; bought += q; let L = Math.max(0, Math.round(gamma(rl, p.lead, p.leadSd))); if (p.stopDays && t >= p.stopDay && t < p.stopDay + p.stopDays) L += p.stopDay + p.stopDays - t; open.push({ day: t + L + 1, q }); }
      held += hand; waiting += back; rows.push({ t, demand: want, hand, position: position + q, ordered: q, arrived: got, short: miss, back });
    }
    const year = p.D / p.d, scale = year / days, misses = asked - now, average = held / days;
    return { rows, service: cycles ? good / cycles : null, cycles, fill: asked ? now / asked : 1, average, orders: orders * scale, shortDays: shortDays * scale, short: misses * scale, ordering: orders * scale * p.K, holding: average * p.h, shortage: misses * scale * p.pen, invest: average * p.c, turnover: average ? (lost ? now : asked) * scale / average : null, balance: first + bought - sum(open.map(o => o.q)) + back - hand - (lost ? now : asked) };
  }
  // Average of many runs. The same seeds give the same demand to every policy, so comparisons are fair.
  function manyRuns(p, policy, { runs = 200, ...o } = {}) { const r = Array.from({ length: runs }, (_, i) => runPolicy(p, policy, { ...o, seed: (o.seed ?? 1) + i })), out = {}; for (const k of ['fill', 'average', 'orders', 'shortDays', 'short', 'ordering', 'holding', 'shortage', 'invest']) out[k] = mean(r.map(x => x[k])); const cy = sum(r.map(x => x.cycles)); out.service = cy ? sum(r.map(x => (x.service ?? 0) * x.cycles)) / cy : null; out.total = out.ordering + out.holding + out.shortage; out.turnover = out.average ? p.D / out.average : null; out.anyShort = mean(r.map(x => +(x.shortDays > 0))); return out; }
  // Order-up-to level that covers review period plus lead time at the given service level.
  const coverLevel = (p, T, service) => { const w = p.lead + T; return Math.ceil(p.d * w + normInv(service) * Math.sqrt(w * p.sd ** 2 + p.d ** 2 * p.leadSd ** 2) - 1e-9); };

  // ---------- Lead-time demand by simulation ----------
  function leadSamples(p, n, seed = 1) { const r = C.rng(seed); return Array.from({ length: n }, () => { const L = gamma(r, p.lead, p.leadSd), days = L; return { L, X: gamma(r, p.d * days, p.sd * Math.sqrt(days)) }; }); }

  // ---------- Choosing suppliers ----------
  // rows: numbers by supplier, criteria: [{weight, better: 'high' | 'low'}]
  function weightedScore(rows, crit) { const w = sum(crit.map(c => c.weight)), lo = crit.map((_, j) => Math.min(...rows.map(r => r[j]))), hi = crit.map((_, j) => Math.max(...rows.map(r => r[j]))); return rows.map(r => sum(r.map((v, j) => hi[j] === lo[j] ? crit[j].weight / w : crit[j].weight / w * (crit[j].better === 'high' ? v - lo[j] : hi[j] - v) / (hi[j] - lo[j])))); }
  function topsis(rows, crit) {
    const w = sum(crit.map(c => c.weight)), norm = crit.map((_, j) => Math.sqrt(sum(rows.map(r => r[j] ** 2))) || 1), V = rows.map(r => r.map((v, j) => v / norm[j] * crit[j].weight / w)), pick = good => crit.map((c, j) => { const col = V.map(r => r[j]); return (c.better === 'high') === good ? Math.max(...col) : Math.min(...col); }), best = pick(true), worst = pick(false), dist = (a, b) => Math.sqrt(sum(a.map((v, j) => (v - b[j]) ** 2)));
    return V.map(r => { const a = dist(r, best), b = dist(r, worst); return a + b ? b / (a + b) : 1; });
  }
  // How often each supplier ranks first when every weight moves at random by up to +/- spread.
  function weightTest(rows, crit, method, spread = .3, runs = 2000, seed = 1) { const r = C.rng(seed), win = rows.map(() => 0); for (let i = 0; i < runs; i++) { const s = method(rows, crit.map(c => ({ ...c, weight: c.weight * (1 + spread * (2 * r() - 1)) }))); win[s.indexOf(Math.max(...s))]++; } return win.map(x => x / runs); }

  // ---------- Balancing stock between warehouses ----------
  // sites: [{stock, demand, buffer, space}], cost[i][j] per unit moved, short: value of a unit of demand served, extra: value of a unit of buffer filled.
  // Exact minimum of transfer cost + short x unmet demand + extra x missing buffer (minimum-cost flow, stopped when another move no longer pays).
  function balance(sites, cost, short, extra) {
    const n = sites.length, need = sites.map(s => Math.min(s.demand, s.space ?? Infinity)), spare = sites.map((s, j) => Math.max(0, Math.min(s.buffer, (s.space ?? Infinity) - need[j]))), S = 3 * n, T = S + 1, E = [], add = (u, v, cap, c) => { E.push({ u, v, cap, c }, { u: v, v: u, cap: 0, c: -c }); };
    sites.forEach((s, i) => add(S, i, s.stock, 0)); const at = E.length; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { add(i, n + j, Infinity, (i === j ? 0 : cost[i][j]) - short); add(i, 2 * n + j, Infinity, (i === j ? 0 : cost[i][j]) - extra); } need.forEach((d, j) => add(n + j, T, d, 0)); spare.forEach((d, j) => add(2 * n + j, T, d, 0));
    for (;;) { const D = Array(T + 1).fill(Infinity), via = Array(T + 1).fill(-1); D[S] = 0; for (let k = 0, go = true; k <= T && go; k++) { go = false; E.forEach((e, i) => { if (e.cap > 1e-9 && D[e.u] + e.c < D[e.v] - 1e-9) { D[e.v] = D[e.u] + e.c; via[e.v] = i; go = true; } }); } if (!(D[T] < -1e-9)) break; let f = Infinity; for (let v = T; v !== S; v = E[via[v]].u) f = Math.min(f, E[via[v]].cap); for (let v = T; v !== S; v = E[via[v]].u) { E[via[v]].cap -= f; E[via[v] ^ 1].cap += f; } }
    const move = sites.map((_, i) => sites.map((_, j) => E[at + 4 * (i * n + j) + 1].cap + E[at + 4 * (i * n + j) + 3].cap)), served = sites.map((_, j) => sum(sites.map((_, i) => E[at + 4 * (i * n + j) + 1].cap))), buffer = sites.map((_, j) => sum(sites.map((_, i) => E[at + 4 * (i * n + j) + 3].cap)));
    const after = sites.map((s, i) => s.stock - sum(move[i].filter((_, j) => j !== i)) + sum(move.map((r, k) => k === i ? 0 : r[i]))), transfer = sum(move.flatMap((r, i) => r.map((q, j) => i === j ? 0 : q * cost[i][j]))), unmet = sites.map((s, j) => s.demand - served[j]), thin = sites.map((s, j) => s.buffer - buffer[j]);
    return { move, after, unmet, thin, transfer, total: transfer + short * sum(unmet) + extra * sum(thin) };
  }

  // ---------- Sharing a purchase budget ----------
  // items: [{d, sd, cost, margin, stock, min, max}] for one period. Value of a unit = chance it is needed x margin (or x 1 to reduce shortages).
  // The objective is concave, so buying the unit with the best value per unit of money each time is optimal up to the last unit bought.
  const servedUnits = (d, s, y) => s ? d - s * loss((y - d) / s) : Math.min(d, y);
  function shareBudget(items, budget, goal = 'margin') {
    const worth = i => goal === 'margin' ? i.margin : 1, chance = (i, y) => i.sd ? 1 - normCdf((y - i.d) / i.sd) : y < i.d ? 1 : 0, q = items.map(i => Math.max(0, Math.min(i.max, Math.ceil(i.min - i.stock)))), forced = sum(items.map((i, k) => q[k] * i.cost)); if (forced > budget + 1e-9) return { short: forced };
    // Find the cut-off value per unit of money by bisection, then fill the rest unit by unit.
    const level = l => items.map((i, k) => { if (!i.cost) return i.max; const x = l * i.cost / worth(i); let y = x >= 1 ? 0 : i.sd ? x <= 0 ? Infinity : i.d + normInv(1 - x) * i.sd : i.d; return Math.max(q[k], Math.min(i.max, Math.floor(y - i.stock))); }), spend = a => sum(a.map((x, k) => x * items[k].cost)); let lo = 0, hi = Math.max(...items.map(i => worth(i) / (i.cost || 1))) + 1e-9;
    let buy = level(1e-6 * hi); if (spend(buy) > budget) { for (let n = 0; n < 80; n++) { const m = (lo + hi) / 2; spend(level(m)) > budget ? lo = m : hi = m; } buy = level(hi); } else hi = 0;
    let left = budget - spend(buy); for (let n = 0; n < 5000; n++) { let b = -1, bv = 1e-6 * (goal === 'margin' ? 1 : 1e-3); items.forEach((i, k) => { if (buy[k] + 1 > i.max || i.cost > left + 1e-9) return; const v = chance(i, i.stock + buy[k]) * worth(i) / (i.cost || 1); if (v > bv) { b = k; bv = v; } }); if (b < 0) break; buy[b]++; left -= items[b].cost; }
    const value = a => sum(items.map((i, k) => (servedUnits(i.d, i.sd, i.stock + a[k]) - servedUnits(i.d, i.sd, i.stock)) * worth(i))); return { buy, spent: budget - left, left, gain: value(buy), rate: hi, value, served: items.map((i, k) => servedUnits(i.d, i.sd, i.stock + buy[k])) };
  }

  // ---------- Working capital ----------
  function cashCycle({ stock, cogs, sales, receivable, payable, days = 365 }) { const ok = (a, b) => Number.isFinite(a) && b > 0 ? a / b * days : null, dio = ok(stock, cogs), dso = ok(receivable, sales), dpo = ok(payable, cogs); return { dio, dso, dpo, ccc: [dio, dso, dpo].includes(null) ? null : dio + dso - dpo, turns: stock > 0 && cogs >= 0 ? cogs / stock : null }; }
  // Quantity discounts: tiers [{from, price}], holding as a share of price. Returns the best order size over all tiers.
  function discountQ(D, K, rate, tiers) { const t = [...tiers].sort((a, b) => a.from - b.from); return t.map((x, i) => { const top = i + 1 < t.length ? t[i + 1].from - 1 : Infinity, Q = Math.max(x.from, Math.min(top, Math.sqrt(2 * D * K / (rate * x.price)))); return { ...x, Q, total: D * x.price + D / Q * K + Q / 2 * rate * x.price }; }).reduce((a, b) => b.total < a.total - 1e-9 ? b : a); }

  // ---------- Item classification ----------
  // items: [{name, cost, demand: [numbers or null], stock}]. Missing months are left out, never read as zero.
  function classify(items, { a = 80, b = 95, x = .25, y = .5, minMonths = 6, fast = 75 } = {}) {
    const rows = items.map(i => { const seen = i.demand.filter(v => v !== null), n = seen.length, m = n ? mean(seen) : null, zeros = seen.filter(v => v === 0).length; return { ...i, months: n, missing: i.demand.length - n, zeros, mean: m, yearly: m === null ? null : m * 12, fsn: !n ? null : zeros === n ? 'N' : (n - zeros) / n * 100 >= fast - 1e-9 ? 'F' : 'S', value: m === null || i.cost === null ? null : m * 12 * i.cost, cv: m > 0 && n >= 2 ? sd(seen) / m : null }; });
    const known = rows.filter(r => r.value !== null).sort((p, q) => q.value - p.value), total = sum(known.map(r => r.value)); let run = 0;
    for (const r of known) { r.share = total ? r.value / total * 100 : 0; r.abc = !r.value ? 'C' : run < a - 1e-9 ? 'A' : run < b - 1e-9 ? 'B' : 'C'; run += r.share; r.cum = run; r.xyz = r.mean === 0 ? 'none' : r.months < minMonths ? 'few' : r.zeros / r.months > .25 ? 'Z' : r.cv <= x ? 'X' : r.cv <= y ? 'Y' : 'Z'; }
    return { rows: known, unknown: rows.filter(r => r.value === null), total };
  }
  // items: [{name, stock, cost, usage, usageSd, idle, age, lead}], null when missing. Only measures with enough data are calculated.
  function health(items, { slow = 180, dead = 365, target = 90, lead = 14 } = {}) {
    return items.map(i => { const has = v => v !== null && v !== undefined, value = has(i.stock) && has(i.cost) ? i.stock * i.cost : null, daily = has(i.usage) ? i.usage / 365 : null, cover = has(i.stock) && daily ? i.stock / daily : null, turns = has(i.stock) && i.stock > 0 && has(i.usage) ? i.usage / i.stock : null, wait = has(i.lead) ? i.lead : lead, over = has(i.stock) && daily !== null ? Math.max(0, i.stock - daily * target) : null, risk = has(i.stock) && daily > 0 && has(i.usageSd) && i.usageSd > 0 ? 1 - normCdf((i.stock - daily * wait) / (i.usageSd * Math.sqrt(wait / 30.4))) : null;
      const state = !has(i.stock) ? 'Stock missing' : (has(i.idle) && i.idle >= dead) || (i.usage === 0) ? i.stock > 0 ? 'Non-moving' : 'Not stocked' : i.stock === 0 ? 'Out of stock' : has(i.idle) && i.idle >= slow || (cover !== null && cover > dead) ? 'Slow-moving' : cover === null ? 'Usage missing' : cover > target ? 'Above target' : cover < wait ? 'At risk' : 'In range'; return { ...i, value, cover, turns, over, overValue: over !== null && has(i.cost) ? over * i.cost : null, risk, state }; });
  }

  const Supply = { loss, leadDemand, qrCost, allowed, bestR, optimizeQR, referenceQR, gamma, demandPath, runPolicy, manyRuns, coverLevel, leadSamples, weightedScore, topsis, weightTest, balance, servedUnits, shareBudget, cashCycle, discountQ, classify, health };
  if (typeof module !== 'undefined' && module.exports) module.exports = Supply; else root.Supply = Supply;
})(typeof window !== 'undefined' ? window : globalThis);
