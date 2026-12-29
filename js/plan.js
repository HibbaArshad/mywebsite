// Network planning, supplier delivery records, stock recovery, safety stock investment and purchase planning.
// Pure functions, tested in tests/plan.test.js. In the browser: window.Plan (needs calc.js and supply.js first).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, C = node ? require('./calc.js') : root.Calc, S = node ? require('./supply.js') : root.Supply;
  const { sum, mean, normCdf, normInv } = C, { loss } = S;
  const shortOf = (mu, sg, y) => sg > 0 ? sg * loss((y - mu) / sg) : Math.max(0, mu - y);      // expected units short when demand is normal

  // ---------- Multi-warehouse plan ----------
  // net: { sites: [{ name, d, sd, stock, lead, leadSd, service, freight }], dist: km[i][j], c: unit price, K: cost per purchase order,
  //        hold: % a year, pen: per unit short, move: per unit and 100 km, moveDays, review: days until the next order, budget: money or null }
  // Two checkpoints per warehouse: just before today's purchase arrives (only stock and transfers help), and just before the next one arrives.
  function siteDemand(net, s) { const w = s.lead + net.review, v = s.d ** 2 * s.leadSd ** 2; return { m1: s.d * s.lead, s1: Math.sqrt(s.lead * s.sd ** 2 + v), m2: s.d * w, s2: Math.sqrt(w * s.sd ** 2 + v) }; }
  function setup(net) {
    const keep = net.c * net.hold / 100 / 365;
    return net.sites.map(s => {
      const q = siteDemand(net, s), target = Math.max(0, Math.ceil(q.m2 + normInv(s.service) * q.s2 - 1e-9)), rate = keep * (s.lead + net.review), big = 1000 * Math.max(net.pen, 1) + 1e4;
      const left = z => z - q.m2 + shortOf(q.m2, q.s2, z);
      return { ...q, target, early: y => net.pen * shortOf(q.m1, q.s1, y), late: z => net.pen * shortOf(q.m2, q.s2, z), holding: z => rate * left(z), miss: z => big * Math.max(0, target - z) };
    });
  }
  // Convex minimum-cost flow. Units move along warehouse-to-warehouse and supplier-to-warehouse links; the shortage, holding and target terms are convex.
  // Each warehouse can ship only its own stock (no passing through a third warehouse).
  // Start from "do nothing" and cancel cost-saving cycles, first in large steps, then unit by unit. At step 1, no saving cycle left means the plan is optimal.
  function flow(net, F, { buy, move, most }) {
    const n = net.sites.length, x = net.sites.map((s, i) => net.sites.map((_, j) => i === j ? s.stock : 0)), q = Array(n).fill(0), y = net.sites.map(s => s.stock), Y = i => i, Z = i => n + i, A = i => 2 * n + i, P = 3 * n, G = 3 * n + 1, N = 3 * n + 2, g = F.map(f => z => f.late(z) + f.holding(z) + f.miss(z)); let bought = 0;
    const tr = (i, j) => net.dist[i][j] / 100 * net.move; let step = 1; while (step < Math.max(...y, ...F.map(f => f.target)) / 3) step *= 2;
    for (; step >= 1; step /= 2) for (let guard = 0; guard < 20000; guard++) {
      const E = [], add = (u, v, w, go) => E.push({ u, v, w, go }), D = step;
      for (let i = 0; i < n; i++) {
        add(Y(i), Z(i), F[i].early(y[i] + D) - F[i].early(y[i]), () => { y[i] += D; }); if (y[i] >= D) add(Z(i), Y(i), F[i].early(y[i] - D) - F[i].early(y[i]), () => { y[i] -= D; });
        const z = y[i] + q[i]; add(Z(i), G, g[i](z + D) - g[i](z), () => {}); if (z >= D) add(G, Z(i), g[i](z - D) - g[i](z), () => {});
        if (buy[i]) add(P, Z(i), D * net.sites[i].freight, () => { q[i] += D; }); if (q[i] >= D) add(Z(i), P, -D * net.sites[i].freight, () => { q[i] -= D; });
        if (move) for (let j = 0; j < n; j++) { const w = i === j ? 0 : D * tr(i, j); add(A(i), Y(j), w, () => { x[i][j] += D; }); if (x[i][j] >= D) add(Y(j), A(i), -w, () => { x[i][j] -= D; }); }
      }
      if (bought + D <= most) add(G, P, 0, () => { bought += D; }); if (bought >= D) add(P, G, 0, () => { bought -= D; });
      const dist = Array(N).fill(0), via = Array(N).fill(null); let last = -1; for (let k = 0; k < N; k++) { last = -1; for (const e of E) if (dist[e.u] + e.w < dist[e.v] - 1e-7) { dist[e.v] = dist[e.u] + e.w; via[e.v] = e; last = e.v; } if (last < 0) break; } if (last < 0) break;
      let v = last; for (let k = 0; k < N; k++) v = via[v].u; const cycle = []; let u = v; do { cycle.push(via[u]); u = via[u].u; } while (u !== v); if (sum(cycle.map(e => e.w)) > -1e-7) break; cycle.forEach(e => e.go());
    }
    x.forEach((r, i) => { r[i] = 0; }); return { x, q, y, z: y.map((a, i) => a + q[i]) };
  }
  function costOf(net, F, r) {
    const n = net.sites.length, transfer = sum(r.x.flatMap((a, i) => a.map((u, j) => u ? u * net.dist[i][j] / 100 * net.move : 0))), orders = r.q.filter(u => u > 0).length, ordering = orders * net.K, freight = sum(r.q.map((u, i) => u * net.sites[i].freight)), holding = sum(F.map((f, i) => f.holding(r.z[i]))), shortage = sum(F.map((f, i) => f.early(r.y[i]) + f.late(r.z[i]))), gap = F.map((f, i) => Math.max(0, f.target - r.z[i]));
    return { transfer, ordering, freight, holding, shortage, orders, spend: sum(r.q) * net.c, moved: sum(r.x.flat()), bought: sum(r.q), total: transfer + ordering + freight + holding + shortage, gap, rank: sum(F.map((f, i) => f.miss(r.z[i]))), n };
  }
  // The fixed cost of each purchase order makes the choice of who orders a yes-or-no decision: solved by branch and bound.
  function networkPlan(net, { move = true, purchase = true } = {}) {
    const n = net.sites.length, F = setup(net), most = purchase ? net.budget == null ? Infinity : Math.floor(net.budget / net.c + 1e-9) : 0; let best = null, solved = 0;
    const value = r => { const c = costOf(net, F, r); return { ...r, ...c, score: c.total + c.rank }; };
    const search = (fixed, k) => {
      const buy = fixed.map(v => v !== 0), r = value(flow(net, F, { buy, move, most })); solved++; const bound = r.score - r.ordering + net.K * fixed.filter(v => v === 1).length;
      if (!best || r.score < best.score - 1e-6) best = r; if (bound >= best.score - 1e-6 || k === n) return; const next = [...fixed]; next[k] = 0; search(next, k + 1); next[k] = 1; search(next, k + 1);
    };
    if (!purchase || !net.K) { best = value(flow(net, F, { buy: Array(n).fill(purchase), move, most })); solved = 1; } else search(Array(n).fill(-1), 0);
    return { ...best, solved, target: F.map(f => f.target), stats: F };
  }
  const doNothing = net => { const F = setup(net), n = net.sites.length, r = { x: net.sites.map(() => Array(n).fill(0)), q: Array(n).fill(0), y: net.sites.map(s => s.stock), z: net.sites.map(s => s.stock) }, c = costOf(net, F, r); return { ...r, ...c, score: c.total + c.rank, target: F.map(f => f.target), stats: F }; };
  // Day-by-day check of a plan. Demand and lead times are gamma draws; transfers leave today and arrive after moveDays. Same seed, same luck for every plan.
  function testPlan(net, r, { runs = 400, seed = 1 } = {}) {
    const H = Math.max(...net.sites.map(s => Math.round(s.lead + net.review))), n = net.sites.length;
    const sites = net.sites.map((s, j) => {
      const rnd = C.rng(seed * 7919 + j * 104729 + 1), arrive = sum(r.x.map((a, i) => i === j ? 0 : a[j])), start = s.stock - sum(r.x[j]); let good = 0, asked = 0, short = 0; const days = Array.from({ length: H + 1 }, () => []);
      for (let k = 0; k < runs; k++) {
        const L1 = Math.round(S.gamma(rnd, s.lead, s.leadSd)), end = net.review + Math.round(S.gamma(rnd, s.lead, s.leadSd)), last = Math.max(end, H); let net0 = start, carry = 0, dry = false; days[0].push(start);
        for (let t = 1; t <= last; t++) { if (t === net.moveDays + 1) net0 += arrive; if (t === L1 + 1) net0 += r.q[j]; const g = S.gamma(rnd, s.d, s.sd) + carry, w = Math.max(0, Math.round(g)); carry = g - w; const miss = Math.max(0, w - Math.max(0, net0)); net0 -= w; if (t <= end) { asked += w; short += miss; if (miss) dry = true; } if (t <= H) days[t].push(net0); }
        if (!dry) good++;
      }
      return { service: good / runs, fill: asked ? 1 - short / asked : 1, asked: asked / runs, short: short / runs, band: days.map(a => { a.sort((p, q) => p - q); return [.1, .5, .9].map(f => a[Math.min(a.length - 1, Math.floor(f * a.length))]); }) };
    });
    return { sites, fill: 1 - sum(sites.map(s => s.short)) / (sum(sites.map(s => s.asked)) || 1), short: sum(sites.map(s => s.short)), service: Math.min(...sites.map(s => s.service)), n };
  }

  // ---------- Supplier delivery records ----------
  // rows: [{ supplier, ordered, promised, received (day numbers, received may be null), qty, got }]
  const wilson = (k, n, z = 1.959964) => { if (!n) return [0, 1]; const p = k / n, a = 1 + z * z / n, m = p + z * z / 2 / n, w = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return [Math.max(0, (m - w) / a), Math.min(1, (m + w) / a)]; };
  function deliveries(rows, { d = 0, sd = 0, service = .95 } = {}) {
    return [...new Set(rows.map(r => r.supplier))].map(name => {
      const all = rows.filter(r => r.supplier === name), done = all.filter(r => r.received !== null), n = done.length, days = done.map(r => r.received - r.ordered), late = done.filter(r => r.received > r.promised), full = done.filter(r => r.got >= r.qty), lead = n ? mean(days) : null, leadSd = n > 1 ? C.sd(days) : null, q = sum(done.map(r => r.qty));
      return { name, n, open: all.length - n, days, lead, leadSd, promised: n ? mean(done.map(r => r.promised - r.ordered)) : null, onTime: n ? 1 - late.length / n : null, range: wilson(n - late.length, n), delay: late.length ? mean(late.map(r => r.received - r.promised)) : 0, fill: q ? sum(done.map(r => Math.min(r.got, r.qty))) / q : null, otif: n ? done.filter(r => r.received <= r.promised && r.got >= r.qty).length / n : null, complete: n ? full.length / n : null, worst: n ? Math.max(...days) : null, buffer: leadSd === null ? null : Math.max(0, Math.ceil(normInv(service) * Math.sqrt(lead * sd ** 2 + d ** 2 * leadSd ** 2) - 1e-9)) };
    });
  }

  // ---------- Slow and dead stock: keep or release ----------
  // Economic retention. A unit used at time t saves its cost then, but costs holding until then and may become obsolete first.
  // rates per year: capital, hold, risk (chance of becoming obsolete). worth: share of cost recovered today.
  function keepTime({ capital, hold, risk, worth }) { const r = capital + risk; if (worth >= 1) return 0; if (r < 1e-9) return hold > 0 ? (1 - worth) / hold : Infinity; const a = hold / r; return worth + a > 0 ? Math.max(0, Math.log((1 + a) / (worth + a)) / r) : Infinity; }
  function keepValue(cost, use, units, { capital, hold, risk }) { if (!units || !use) return units ? -Infinity : 0; const T = units / use, r = capital + risk; return cost * use * (r < 1e-9 ? T - hold * T * T / 2 : (1 + hold / r) * (1 - Math.exp(-r * T)) / r - hold * T / r); }
  function retain({ stock, cost, use }, rates) {
    const limit = keepTime(rates), keep = use > 0 ? Math.min(stock, limit === Infinity ? stock : Math.floor(use * limit + 1e-9)) : 0, release = stock - keep, cash = release * cost * rates.worth, held = keepValue(cost, use, keep, rates), all = use > 0 ? keepValue(cost, use, stock, rates) : null;
    return { limit, keep, release, cash, writeOff: release * cost - cash, value: held + cash, all, years: use > 0 ? stock / use : null };
  }

  // ---------- Safety stock under one investment limit ----------
  // items: [{ D (a year), sg (SD during lead time), Q, cost, weight }]. Minimize weighted units short a year, sum of w D/Q x sg x G(z), with sum of cost x sg x z <= budget.
  const zAt = (i, l) => { const a = l * i.cost * i.Q / (i.weight * i.D || 1e-12); return a >= .5 ? 0 : a <= 2e-4 ? 3.54 : normInv(1 - a); };
  function investSafety(items, budget) {
    const spend = z => sum(items.map((i, k) => i.cost * i.sg * z[k])), short = z => items.map((i, k) => i.D / i.Q * i.sg * loss(z[k])), at = l => items.map(i => i.sg > 0 ? zAt(i, l) : 0); let lo = 0, hi = Math.max(...items.map(i => i.weight * i.D / (i.cost * i.Q || 1e-12)));
    let z = at(0); if (spend(z) > budget) { for (let k = 0; k < 90; k++) { const m = (lo + hi) / 2; spend(at(m)) > budget ? lo = m : hi = m; } z = at(hi); } else hi = 0;
    const base = sum(items.map(i => i.cost * i.sg)), same = items.map(() => base ? Math.min(3.54, budget / base) : 0), sm = f => sum(f.map((v, k) => v * items[k].weight)), D = sum(items.map(i => i.D)), wrap = a => { const s = short(a); return { z: a, spend: spend(a), short: s, lost: sm(s), availability: D ? 1 - sum(s) / D : 1 }; };
    return { ...wrap(z), rate: hi, same: wrap(same), max: spend(at(0)) };
  }

  // ---------- Purchase plan ----------
  // items: [{ name, stock, coming, d, sd, lead, cost, pen, moq, pack }]. Each item: no order, the smallest order, or the full order up to its target.
  const lot = (need, i) => { const p = i.pack || 1; return Math.ceil(Math.max(need, i.moq || 0, 1) / p - 1e-9) * p; };
  function purchasePlan(items, { review = 7, service = .95, budget = Infinity, limit = 300000 } = {}) {
    const rows = items.map((i, k) => {
      const w = i.lead + review, mu = i.d * w, sg = Math.sqrt(w) * i.sd, position = i.stock + i.coming, target = Math.max(0, Math.ceil(mu + normInv(service) * sg - 1e-9)), need = target - position, worth = u => i.pen * (shortOf(mu, sg, position) - shortOf(mu, sg, position + u)), full = need > 0 ? lot(need, i) : 0, small = need > 0 ? Math.min(full, lot(1, i)) : 0;
      const opts = []; if (small) opts.push(small); if (full > small) opts.push(full); return { ...i, k, position, target, need: Math.max(0, need), cover: i.d > 0 ? position / i.d : Infinity, risk: sg > 0 ? 1 - normCdf((position - i.d * i.lead) / (Math.sqrt(i.lead) * i.sd || 1e-9)) : position < i.d * i.lead ? 1 : 0, options: opts.map(u => ({ u, cost: u * i.cost, value: worth(u) })), full };
    });
    // Orders are concave steps (the first units help most), so a fractional fill of the steps bounds every branch.
    const list = rows.filter(r => r.options.length).sort((a, b) => b.options[0].value / b.options[0].cost - a.options[0].value / a.options[0].cost), steps = list.flatMap((r, n) => r.options.map((o, j) => ({ n, cost: o.cost - (j ? r.options[0].cost : 0), value: o.value - (j ? r.options[0].value : 0) }))).sort((a, b) => b.value / b.cost - a.value / a.cost);
    let best = { value: -1, pick: [] }, nodes = 0; const pick = Array(list.length).fill(-1), bound = (n, money) => { let v = 0; for (const s of steps) { if (s.n < n) continue; if (s.cost <= money) { v += s.value; money -= s.cost; } else { v += s.value * money / s.cost; break; } } return v; };
    const go = (n, money, v) => { if (v > best.value + 1e-9) best = { value: v, pick: [...pick] }; if (n === list.length || nodes++ > limit || v + bound(n, money) <= best.value + 1e-9) return; for (let j = list[n].options.length - 1; j >= 0; j--) { const o = list[n].options[j]; if (o.cost <= money + 1e-9) { pick[n] = j; go(n + 1, money - o.cost, v + o.value); } } pick[n] = -1; go(n + 1, money, v); };
    go(0, budget, 0); const chosen = new Map(list.map((r, n) => [r.k, best.pick[n] >= 0 ? r.options[best.pick[n]] : null])); let spent = 0; rows.forEach(r => { const o = chosen.get(r.k); r.buy = o ? o.u : 0; r.spend = o ? o.cost : 0; r.value = o ? o.value : 0; spent += r.spend; });
    return { rows, spent, value: Math.max(0, best.value), exact: nodes <= limit, wanted: sum(rows.map(r => r.full * r.cost)), all: sum(rows.map(r => r.options.length ? r.options.at(-1).value : 0)) };
  }

  const Plan = { shortOf, siteDemand, networkPlan, doNothing, testPlan, costOf, setup, wilson, deliveries, keepTime, keepValue, retain, investSafety, purchasePlan };
  if (node) module.exports = Plan; else root.Plan = Plan;
})(typeof window !== 'undefined' ? window : globalThis);
