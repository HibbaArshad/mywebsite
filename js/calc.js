// Pure calculation functions: no page access, so they can be tested with Node.
// In the browser they are available as window.Calc.
(function (root) {
  'use strict';
  const sum = a => a.reduce((x, y) => x + y, 0);
  const mean = a => sum(a) / a.length;
  const sd = a => a.length < 2 ? 0 : Math.sqrt(sum(a.map(x => (x - mean(a)) ** 2)) / (a.length - 1));   // sample SD
  const up = x => Math.ceil(x - 1e-9);                                                                // round up, ignoring float noise

  // Inverse of the standard normal CDF (Acklam's approximation, relative error about 1e-9).
  function normInv(p) {
    if (!(p > 0 && p < 1)) return NaN;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
      b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
      c = [-.007784894002430293, -.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [.007784695709041462, .3224671290700398, 2.445134137142996, 3.754408661907416];
    const tail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    if (p < .02425) return tail(Math.sqrt(-2 * Math.log(p)));
    if (p > .97575) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
    const q = p - .5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  // ---------- Inventory ----------
  // Demand and lead time must use the same time unit. service is a fraction, such as 0.95.
  function reorder({ demand, demandSd, lead, leadSd, service }) {
    const spread = Math.sqrt(lead * demandSd ** 2 + demand ** 2 * leadSd ** 2);
    const safety = Math.max(0, up(normInv(service) * spread)), usage = demand * lead;
    return { spread, safety, usage, reorder: up(usage + safety) };
  }
  function eoq({ demand, orderCost, holding }) {
    const q = Math.sqrt(2 * demand * orderCost / holding), cost = x => demand / x * orderCost + x / 2 * holding;
    return { q, cost, orders: demand / q };
  }
  // items: [{name, cost, demand: [per period]}]. An item that crosses a cut-off stays in the higher class.
  function abcxyz(items, { a = .8, b = .95, x = .25, y = .5 } = {}) {
    const rows = items.map(i => ({ name: i.name, value: i.cost * sum(i.demand), cv: mean(i.demand) > 0 ? sd(i.demand) / mean(i.demand) : null })).sort((p, q) => q.value - p.value);
    const total = sum(rows.map(r => r.value)); let before = 0;
    for (const r of rows) {
      r.share = total ? r.value / total : 0;
      const abc = r.value > 0 && before < a - 1e-9 ? 'A' : r.value > 0 && before < b - 1e-9 ? 'B' : 'C';
      r.cls = abc + (r.cv === null || r.cv > y ? 'Z' : r.cv > x ? 'Y' : 'X'); before += r.share;
    }
    return rows;
  }
  // Repeatable random numbers (mulberry32) and normal draws (Box-Muller).
  function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  // Daily stock simulation. Order of events: receive, sell, review. Unmet demand is lost.
  function simulate({ demand, demandSd, lead, leadSd, point, quantity, days, seed = 1 }) {
    const r = rng(seed), arrivals = []; let stock = point + quantity, asked = 0, sold = 0, out = 0, orders = 0, held = 0; const series = [], placed = [];
    for (let t = 0; t < days; t++) {
      for (let i = arrivals.length - 1; i >= 0; i--) if (arrivals[i].day <= t) { stock += arrivals[i].q; arrivals.splice(i, 1); }
      const want = Math.max(0, Math.round(demand + demandSd * normal(r))), got = Math.min(want, stock);
      stock -= got; asked += want; sold += got; if (got < want) out++;
      let position = stock + sum(arrivals.map(x => x.q)), many = 0;
      while (position <= point && many < 1000) { arrivals.push({ day: t + 1 + Math.max(0, Math.round(lead + leadSd * normal(r))), q: quantity }); position += quantity; orders++; many++; if (many === 1) placed.push(t); }
      held += stock; series.push(stock);
    }
    return { series, placed, fill: asked ? sold / asked : 1, stockoutDays: out, average: held / days, orders, lost: asked - sold };
  }

  // ---------- Forecasting ----------
  function smooth(y, alpha) { let level = y[0], sse = 0; for (let i = 1; i < y.length; i++) { sse += (y[i] - level) ** 2; level += alpha * (y[i] - level); } return { level, sse }; }
  function bestAlpha(y) { let best = { sse: Infinity }; for (let k = 1; k <= 20; k++) { const s = smooth(y, k / 20); if (s.sse < best.sse) best = { ...s, alpha: k / 20 }; } return best; }
  const forecast = {
    'Last value': (y, h) => Array(h).fill(y[y.length - 1]),
    'Three-month average': (y, h) => Array(h).fill(mean(y.slice(-3))),
    'Exponential smoothing': (y, h) => Array(h).fill(bestAlpha(y).level),
    'Straight-line trend': (y, h) => { const n = y.length, mx = (n - 1) / 2, my = mean(y), b = sum(y.map((v, i) => (i - mx) * (v - my))) / sum(y.map((_, i) => (i - mx) ** 2)); return Array.from({ length: h }, (_, i) => Math.max(0, my + b * (n + i - mx))); },
    'Same month last year': (y, h) => y.length < 12 ? null : Array.from({ length: h }, (_, i) => y[y.length - 12 + i % 12]),
  };
  // bias is forecast minus actual: positive means over-forecasting.
  function errors(actual, predicted) {
    const e = actual.map((a, i) => predicted[i] - a), total = sum(actual);
    return { mae: mean(e.map(Math.abs)), rmse: Math.sqrt(mean(e.map(x => x * x))), wape: total ? sum(e.map(Math.abs)) / total : NaN, bias: total ? sum(e) / total : NaN };
  }

  // ---------- Business ----------
  // metrics: [{name, weight}], rows: [{name, pairs: [[target, actual], ...]}]. Attainment is capped so one metric cannot hide another.
  function scorecard(metrics, rows, cap = 1.2) {
    const w = sum(metrics.map(m => m.weight));
    return rows.map(r => {
      const attain = r.pairs.map(([t, a]) => a / t), parts = attain.map((x, i) => Math.min(x, cap) * metrics[i].weight / w);
      return { name: r.name, attain, score: sum(parts), gaps: r.pairs.map(([t, a]) => a - t), weakest: attain.indexOf(Math.min(...attain)) };
    }).sort((p, q) => q.score - p.score);
  }
  function pricing({ price, cost, fixed, volume }) {
    const unit = price - cost, revenue = price * volume, profit = unit * volume - fixed, even = unit > 0 ? fixed / unit : Infinity;
    return { unit, margin: unit / price, markup: cost > 0 ? unit / cost : Infinity, revenue, profit, breakEven: even, safety: volume > 0 ? (volume - even) / volume : -Infinity };
  }
  // Extra volume (fraction) needed to keep total contribution after a price change.
  const volumeNeeded = (price, cost, change) => { const after = price * (1 + change) - cost; return after > 0 ? (price - cost) / after - 1 : Infinity; };
  // Price-volume split of a revenue gap. The two parts add up to the total.
  const priceVolume = ({ targetUnits, targetPrice, units, price }) => ({ volume: (units - targetUnits) * targetPrice, price: (price - targetPrice) * units, total: units * price - targetUnits * targetPrice });

  // ---------- Rates ----------
  // Wilson score interval for k events in n units.
  function wilson(k, n, confidence = .95) {
    const z = normInv(.5 + confidence / 2), p = k / n, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, h = z / d * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return { rate: p, low: Math.max(0, m - h), high: Math.min(1, m + h) };
  }
  // Compares each group with the pooled rate of all the other groups.
  function claimRates(rows, confidence = .99) {
    const N = sum(rows.map(r => r.units)), K = sum(rows.map(r => r.claims));
    return { overall: K / N, rows: rows.map(r => { const w = wilson(r.claims, r.units, confidence), rest = N > r.units ? (K - r.claims) / (N - r.units) : null; return { ...r, ...w, rest, signal: rest === null ? 'only group' : w.low > rest ? 'higher' : w.high < rest ? 'lower' : 'unclear' }; }) };
  }

  // ---------- Slow-moving demand ----------
  // Croston smooths order size and gap separately. SBA corrects its upward bias. TSB lets demand fade when sales stop.
  function croston(y, alpha = .1, kind = 'croston') {
    const first = y.findIndex(v => v > 0); if (first < 0) return { path: y.map(() => 0), next: 0 };
    let size = y[first], gap = first + 1, chance = 1 / (first + 1), since = 0; const path = [], rate = () => kind === 'tsb' ? chance * size : size / gap * (kind === 'sba' ? 1 - alpha / 2 : 1);
    y.forEach((v, t) => {
      path.push(t <= first ? null : rate());                       // forecast made before seeing month t
      if (t <= first) return; since++;
      if (v > 0) { size += alpha * (v - size); gap += alpha * (since - gap); chance += alpha * (1 - chance); since = 0; } else chance -= alpha * chance;
    });
    return { path, next: rate() };
  }
  // Demand pattern by average gap (ADI) and squared variation of order size (Syntetos and Boylan cut-offs).
  function demandPattern(y) {
    const d = y.filter(v => v > 0); if (!d.length) return { adi: null, cv2: null, name: 'No demand' };
    const adi = y.length / d.length, cv2 = (sd(d) / mean(d)) ** 2;
    return { adi, cv2, name: adi < 1.32 ? cv2 < .49 ? 'Smooth' : 'Erratic' : cv2 < .49 ? 'Intermittent' : 'Lumpy' };
  }
  // Smallest stock that would have covered the given share of past windows of `lead` periods.
  function windowCover(y, lead, share) { const w = []; for (let i = 0; i + lead <= y.length; i++) w.push(sum(y.slice(i, i + lead))); w.sort((a, b) => a - b); return w.length ? w[Math.min(w.length - 1, up(share * w.length) - 1)] : null; }
  // rows: [{name, stock, cost, usage (units in 12 months), idle (days since last sale)}]
  function stockHealth(rows, target = 90, dead = 365) {
    return rows.map(r => {
      const daily = r.usage / 365, cover = r.usage > 0 ? r.stock / daily : Infinity, value = r.stock * r.cost, extra = Math.max(0, r.stock - daily * target) * r.cost;
      return { ...r, value, cover: r.stock === 0 ? 0 : cover, turns: r.stock > 0 ? r.usage / r.stock : null, extra, state: r.stock === 0 ? (r.usage > 0 ? 'Out of stock' : 'Not stocked') : r.usage === 0 || r.idle >= dead ? 'Not moving' : cover > target * 2 ? 'Too much' : cover < target / 3 ? 'Running low' : 'In range' };
    }).sort((a, b) => b.extra - a.extra);
  }

  // ---------- Signals and variance ----------
  // Individuals and moving range chart. 2.66 = 3 / 1.128 turns the average moving range into three-sigma limits.
  function controlChart(y, run = 8) {
    const m = mean(y), mr = mean(y.slice(1).map((v, i) => Math.abs(v - y[i]))), hi = m + 2.66 * mr, lo = m - 2.66 * mr, flags = y.map(v => v > hi || v < lo ? 'outside' : ''); let side = 0, count = 0;
    y.forEach((v, i) => { const s = Math.sign(v - m); count = s && s === side ? count + 1 : s ? 1 : 0; side = s; if (count >= run) for (let k = i - count + 1; k <= i; k++) flags[k] ||= 'run'; });
    return { mean: m, mr, hi, lo, flags };
  }
  // Splits a revenue gap into volume, mix and price. The three parts add up to the total.
  function priceVolumeMix(rows) {
    const T = sum(rows.map(r => r.tu)), A = sum(rows.map(r => r.au)), avg = sum(rows.map(r => r.tu * r.tp)) / T;
    const out = rows.map(r => ({ name: r.name, gap: r.au * r.ap - r.tu * r.tp, price: (r.ap - r.tp) * r.au, mix: (r.au - A * r.tu / T) * r.tp, volume: (A - T) * r.tu / T * r.tp })), t = k => sum(out.map(r => r[k]));
    return { rows: out, target: avg * T, actual: sum(rows.map(r => r.au * r.ap)), volume: t('volume'), mix: t('mix'), price: t('price'), gap: t('gap') };
  }

  // ---------- Time to failure ----------
  // rows: [{t, failed, working}]. "working" units were last seen still working at age t.
  function survival(rows) {
    const m = new Map(); rows.forEach(r => { const x = m.get(r.t) || { t: r.t, failed: 0, working: 0 }; x.failed += r.failed; x.working += r.working; m.set(r.t, x); });
    const s = [...m.values()].sort((a, b) => a.t - b.t); let risk = sum(s.map(r => r.failed + r.working)), S = 1, g = 0; const steps = [];
    for (const r of s) {
      if (r.failed) { S *= 1 - r.failed / risk; g += risk > r.failed ? r.failed / (risk * (risk - r.failed)) : 0; const se = S * Math.sqrt(g); steps.push({ t: r.t, risk, failed: r.failed, S, low: Math.max(0, S - 1.96 * se), high: Math.min(1, S + 1.96 * se) }); }
      risk -= r.failed + r.working;
    }
    return { steps, median: steps.find(x => x.S <= .5 + 1e-12)?.t ?? null, at: t => { let v = 1; for (const x of steps) if (x.t <= t) v = x.S; return v; }, last: s.length ? s[s.length - 1].t : 0 };
  }

  // ---------- Rough sets ----------
  // rows: array of arrays, attrs: column indexes. Returns groups of row indexes that look identical.
  function partition(rows, attrs) { const m = new Map(); rows.forEach((r, i) => { const k = JSON.stringify(attrs.map(a => r[a])); m.has(k) ? m.get(k).push(i) : m.set(k, [i]); }); return [...m.values()]; }
  function approximate(rows, attrs, target) {
    const X = new Set(target), lower = [], upper = [];
    for (const g of partition(rows, attrs)) { const hit = g.filter(i => X.has(i)).length; if (hit) upper.push(...g); if (hit === g.length) lower.push(...g); }
    const by = (a, b) => a - b; lower.sort(by); upper.sort(by);
    return { lower, upper, boundary: upper.filter(i => !lower.includes(i)), accuracy: upper.length ? lower.length / upper.length : 1 };
  }
  const conflicts = (rows, attrs, d) => partition(rows, attrs).filter(g => new Set(g.map(i => rows[i][d])).size > 1).flat();
  // Rows whose decision is settled by the chosen columns (the positive region).
  const settled = (rows, attrs, d) => rows.length - conflicts(rows, attrs, d).length;
  // All decision reducts, by checking every subset (fine for up to about 10 columns).
  // A reduct settles as many rows as the full table does, with nothing left to remove.
  function reducts(rows, attrs, d) {
    const found = [], n = attrs.length, sets = [], goal = settled(rows, attrs, d);
    for (let b = 0; b < 1 << n; b++) sets.push(attrs.filter((_, i) => b >> i & 1));
    sets.sort((p, q) => p.length - q.length);
    for (const s of sets) if (!found.some(f => f.every(c => s.includes(c))) && settled(rows, s, d) === goal) found.push(s);
    return found;
  }

  // ---------- Graphs ----------
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  // Vertices: non-zero zero divisors of Z_n. Edges: distinct pairs whose product is 0 mod n.
  function zeroDivisorGraph(n) {
    const v = []; for (let x = 1; x < n; x++) if (gcd(x, n) > 1) v.push(x);
    const e = []; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (v[i] * v[j] % n === 0) e.push([v[i], v[j]]);
    const classes = {}; for (const x of v) (classes[gcd(x, n)] ??= []).push(x);
    return { v, e, classes };
  }
  function distances(v, e) {
    const near = new Map(v.map(x => [x, []])); e.forEach(([a, b]) => { near.get(a).push(b); near.get(b).push(a); });
    return new Map(v.map(s => { const d = new Map([[s, 0]]), q = [s]; for (const x of q) for (const y of near.get(x)) if (!d.has(y)) { d.set(y, d.get(x) + 1); q.push(y); } return [s, d]; }));
  }
  function graphProperties(v, e) {
    if (!v.length) return { connected: false, diameter: null, density: null, maxDegree: null };
    const D = distances(v, e), connected = [...D.values()].every(d => d.size === v.length), deg = v.map(x => e.filter(p => p.includes(x)).length);
    return { connected, diameter: connected ? Math.max(...[...D.values()].flatMap(d => [...d.values()])) : null, density: v.length > 1 ? 2 * e.length / (v.length * (v.length - 1)) : null, maxDegree: Math.max(...deg) };
  }
  // Betweenness (Brandes): how often a vertex lies on shortest paths between two others.
  function betweenness(v, e) {
    const near = new Map(v.map(x => [x, []])), B = new Map(v.map(x => [x, 0])); e.forEach(([a, b]) => { near.get(a).push(b); near.get(b).push(a); });
    for (const s of v) {
      const order = [], before = new Map(v.map(x => [x, []])), paths = new Map(v.map(x => [x, 0])), d = new Map([[s, 0]]), q = [s], share = new Map(v.map(x => [x, 0])); paths.set(s, 1);
      for (const x of q) { order.push(x); for (const y of near.get(x)) { if (!d.has(y)) { d.set(y, d.get(x) + 1); q.push(y); } if (d.get(y) === d.get(x) + 1) { paths.set(y, paths.get(y) + paths.get(x)); before.get(y).push(x); } } }
      for (const w of order.reverse()) { for (const x of before.get(w)) share.set(x, share.get(x) + paths.get(x) / paths.get(w) * (1 + share.get(w))); if (w !== s) B.set(w, B.get(w) + share.get(w) / 2); }
    }
    return B;
  }
  function components(v, e) { const D = distances(v, e), seen = new Set(), out = []; for (const x of v) if (!seen.has(x)) { const c = [...D.get(x).keys()]; c.forEach(y => seen.add(y)); out.push(c); } return out; }
  // Vertices whose removal splits the network into more parts.
  const cutVertices = (v, e) => { const k = components(v, e).length; return v.filter(x => components(v.filter(y => y !== x), e.filter(p => !p.includes(x))).length > k); };
  // A smallest resolving set of a connected graph, by checking every subset. Only for small graphs.
  function resolvingSet(v, e) {
    if (v.length < 2) return []; const D = distances(v, e), ok = s => new Set(v.map(x => s.map(w => D.get(w).get(x)).join())).size === v.length;
    const grow = (start, s, size) => { if (s.length === size) return ok(s) ? s : null; for (let i = start; i < v.length; i++) { const r = grow(i + 1, [...s, v[i]], size); if (r) return r; } return null; };
    for (let k = 1; k < v.length; k++) { const r = grow(0, [], k); if (r) return r; }
    return v.slice(1);
  }
  // Attention weights: softmax of scores. A lower temperature focuses on the best match.
  function softmax(scores, temperature = 1) { const m = Math.max(...scores), x = scores.map(s => Math.exp((s - m) / temperature)), t = sum(x); return x.map(v => v / t); }
  function correlation(a, b) { const x = mean(a), y = mean(b), n = sum(a.map((v, i) => (v - x) * (b[i] - y))), d = Math.sqrt(sum(a.map(v => (v - x) ** 2)) * sum(b.map(v => (v - y) ** 2))); return d ? n / d : 0; }

  // Standard normal CDF (Abramowitz and Stegun 26.2.17, error below 1e-7) and density.
  const normPdf = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  function normCdf(x) { const t = 1 / (1 + .2316419 * Math.abs(x)), p = normPdf(x) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - p : p; }
  const quantile = (sorted, p) => { const i = (sorted.length - 1) * p, lo = Math.floor(i); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo); };

  // ---------- Cost of a stock policy ----------
  // Yearly cost of ordering `quantity` whenever stock reaches `point`. Uses the normal loss function for expected shortages.
  function policyCost({ demand, demandSd, lead, leadSd, orderCost, holding, shortage, quantity, point }) {
    const year = demand * 365, mu = demand * lead, sigma = Math.sqrt(lead * demandSd ** 2 + demand ** 2 * leadSd ** 2), z = sigma ? (point - mu) / sigma : 0;
    const short = sigma ? sigma * (normPdf(z) - z * (1 - normCdf(z))) : Math.max(0, mu - point), cycles = year / quantity;
    const parts = { ordering: cycles * orderCost, holding: holding * Math.max(0, quantity / 2 + point - mu), shortage: shortage * cycles * short };
    return { ...parts, total: parts.ordering + parts.holding + parts.shortage, fill: 1 - Math.min(1, short / quantity) };
  }
  // Best quantity and point: alternate the two optimality conditions until they stop changing.
  function bestPolicy(p) {
    const year = p.demand * 365, mu = p.demand * p.lead, sigma = Math.sqrt(p.lead * p.demandSd ** 2 + p.demand ** 2 * p.leadSd ** 2); let q = Math.sqrt(2 * year * p.orderCost / p.holding), r = mu;
    for (let i = 0; i < 100; i++) { const risk = Math.min(.5, q * p.holding / (p.shortage * year)), z = sigma ? normInv(1 - risk) : 0; r = mu + z * sigma; const short = sigma * (normPdf(z) - z * (1 - normCdf(z))), n = Math.sqrt(2 * year * (p.orderCost + p.shortage * short) / p.holding); if (Math.abs(n - q) < 1e-9) break; q = n; }
    return { quantity: q, point: r, ...policyCost({ ...p, quantity: q, point: r }) };
  }

  // ---------- Dashboard ----------
  // rows: [{month, group, revenue, cost, target}] with month as YYYY-MM. Compares the chosen months with the same number of months before them.
  function kpis(rows, months, { group = '', price = 0, cost = 0 } = {}) {
    const all = [...new Set(rows.map(r => r.month))].sort(), now = all.slice(-months), before = all.slice(-2 * months, -months), pick = m => rows.filter(r => m.includes(r.month) && (!group || r.group === group)).map(r => ({ ...r, revenue: r.revenue * (1 + price), cost: r.cost * (1 + cost) })), t = (a, k) => sum(a.map(r => r[k]));
    const total = a => { const revenue = t(a, 'revenue'), c = t(a, 'cost'), target = t(a, 'target'); return { revenue, cost: c, target, profit: revenue - c, margin: revenue ? (revenue - c) / revenue : null, attained: target ? revenue / target : null }; };
    const cur = pick(now), prev = before.length === months ? total(pick(before)) : null, by = k => [...new Set(cur.map(r => r[k]))].sort().map(v => ({ name: v, ...total(cur.filter(r => r[k] === v)) }));
    return { now: total(cur), prev, months: by('month'), groups: by('group').sort((a, b) => b.profit - a.profit), growth: k => prev && prev[k] ? total(cur)[k] / prev[k] - 1 : null };
  }

  // ---------- Optimisation ----------
  // Two-variable linear programme with x, y >= 0. cons: [{a, b, op: '<=' or '>=', c}]. Checks every corner of the feasible region.
  function lp2(obj, cons, max = true) {
    const eps = 1e-7, lines = [...cons, { a: 1, b: 0, op: '>=', c: 0 }, { a: 0, b: 1, op: '>=', c: 0 }], ok = ([x, y]) => lines.every(l => { const v = l.a * x + l.b * y, tol = eps * (1 + Math.abs(l.c)); return l.op === '<=' ? v <= l.c + tol : v >= l.c - tol; }), pts = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const p = lines[i], q = lines[j], d = p.a * q.b - q.a * p.b; if (Math.abs(d) < 1e-12) continue; const v = [(p.c * q.b - q.c * p.b) / d + 0, (p.a * q.c - q.a * p.c) / d + 0]; if (ok(v) && !pts.some(w => Math.hypot(w[0] - v[0], w[1] - v[1]) < 1e-6 * (1 + Math.hypot(...v)))) pts.push(v.map(x => Math.abs(x) < 1e-9 ? 0 : x)); }
    if (!pts.length) return { status: 'infeasible', corners: [] };
    // The region is unbounded in direction (dx, dy) if no constraint ever stops it. Extreme directions lie along constraint lines.
    const rays = lines.flatMap(l => [[l.b, -l.a], [-l.b, l.a]]).filter(([x, y]) => (x || y) && lines.every(l => l.op === '<=' ? l.a * x + l.b * y <= eps : l.a * x + l.b * y >= -eps)), f = p => obj[0] * p[0] + obj[1] * p[1], s = max ? 1 : -1;
    const cx = mean(pts.map(p => p[0])), cy = mean(pts.map(p => p[1])), corners = pts.sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
    if (rays.some(r => s * f(r) > eps)) return { status: 'unbounded', corners, rays };
    const best = corners.reduce((p, q) => s * f(q) > s * f(p) + 1e-9 ? q : p), value = f(best), ties = corners.filter(p => Math.abs(f(p) - value) < 1e-6 * (1 + Math.abs(value)));
    return { status: 'optimal', corners, rays, best, value, ties, slack: cons.map(l => Math.abs(l.a * best[0] + l.b * best[1] - l.c)) };
  }
  // Change in the best value for one more unit of each limit (solved again, not estimated).
  function shadowPrices(obj, cons, max = true) { const base = lp2(obj, cons, max); if (base.status !== 'optimal') return []; return cons.map((l, i) => { const d = 1e-4 * Math.max(1, Math.abs(l.c)), r = lp2(obj, cons.map((k, j) => j === i ? { ...k, c: k.c + d } : k), max); return r.status === 'optimal' ? (r.value - base.value) / d : null; }); }
  // Best whole-number answer inside a bounded region, by checking every grid point (up to a limit).
  function lpWhole(obj, cons, max = true, limit = 4e6) {
    const r = lp2(obj, cons, max); if (r.status !== 'optimal' || r.rays.length) return null; const X = Math.floor(Math.max(...r.corners.map(p => p[0])) + 1e-7), Y = Math.floor(Math.max(...r.corners.map(p => p[1])) + 1e-7); if ((X + 1) * (Y + 1) > limit) return null; let best = null;
    for (let x = 0; x <= X; x++) for (let y = 0; y <= Y; y++) if (cons.every(l => { const v = l.a * x + l.b * y; return l.op === '<=' ? v <= l.c + 1e-7 : v >= l.c - 1e-7; })) { const v = obj[0] * x + obj[1] * y; if (!best || (max ? v > best.value : v < best.value)) best = { point: [x, y], value: v }; }
    return best;
  }
  // Transportation problem by successive cheapest paths (exact for whole-number supply and demand). Unmet demand is allowed when supply is short.
  function transport(cost, supply, demand) {
    const m = supply.length, n = demand.length, S = m + n, T = S + 1, E = []; const add = (u, v, cap, c) => { E.push({ u, v, cap, c }, { u: v, v: u, cap: 0, c: -c }); };
    supply.forEach((s, i) => add(S, i, s, 0)); cost.forEach((r, i) => r.forEach((c, j) => add(i, m + j, Infinity, c))); demand.forEach((d, j) => add(m + j, T, d, 0)); let total = 0, moved = 0;
    for (;;) {
      const D = Array(T + 1).fill(Infinity), via = Array(T + 1).fill(-1); D[S] = 0;
      for (let k = 0, go = true; k <= T && go; k++) { go = false; E.forEach((e, i) => { if (e.cap > 1e-9 && D[e.u] + e.c < D[e.v] - 1e-9) { D[e.v] = D[e.u] + e.c; via[e.v] = i; go = true; } }); }
      if (D[T] === Infinity) break; let f = Infinity; for (let v = T; v !== S; v = E[via[v]].u) f = Math.min(f, E[via[v]].cap);
      for (let v = T; v !== S; v = E[via[v]].u) { E[via[v]].cap -= f; E[via[v] ^ 1].cap += f; } total += f * D[T]; moved += f;
    }
    return { total, moved, plan: cost.map((r, i) => r.map((_, j) => E[2 * (m + i * n + j) + 1].cap)) };
  }

  // ---------- Queues ----------
  // M/M/c queue: random arrivals (rate a), random service (rate s each), c servers. Same time unit for both rates.
  function queue(a, s, c) {
    const load = a / s, use = load / c; if (use >= 1) return { use, stable: false }; let term = 1, total = 1; for (let k = 1; k < c; k++) { term *= load / k; total += term; }
    const last = term * load / c / (1 - use), wait = last / (total + last); return { stable: true, use, waitChance: wait, line: wait * use / (1 - use), wait: wait / (c * s - a) };
  }
  // Simulates n customers in the same queue, first come first served. Returns waiting times.
  function queueSim(a, s, c, n, seed = 1) { const r = rng(seed), free = Array(c).fill(0), w = []; let t = 0; for (let i = 0; i < n; i++) { t -= Math.log(1 - r()) / a; const k = free.indexOf(Math.min(...free)), start = Math.max(t, free[k]); w.push({ at: t, wait: start - t }); free[k] = start - Math.log(1 - r()) / s; } return w; }

  // ---------- Monte Carlo ----------
  // Triangular draw between low and high, most often near mode.
  const triangle = (u, lo, mode, hi) => hi === lo ? lo : u < (mode - lo) / (hi - lo) ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
  // inputs: {units, price, cost, fixed}, each [low, likely, high]. Profit = units x (price - cost) - fixed.
  function profitRisk(inputs, runs = 10000, seed = 1) {
    const r = rng(seed), names = ['units', 'price', 'cost', 'fixed'], draws = Object.fromEntries(names.map(k => [k, []])), out = [];
    for (let i = 0; i < runs; i++) { const v = Object.fromEntries(names.map(k => { const x = triangle(r(), ...inputs[k]); draws[k].push(x); return [k, x]; })); out.push(v.units * (v.price - v.cost) - v.fixed); }
    const sorted = [...out].sort((a, b) => a - b), at = p => quantile(sorted, p);
    return { sorted, mean: mean(out), loss: out.filter(x => x < 0).length / runs, p5: at(.05), p50: at(.5), p95: at(.95), drivers: names.map(k => ({ name: k, r: correlation(draws[k], out) })).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)) };
  }

  // ---------- Supply chain ----------
  // Supplier -> plant -> warehouse -> customers, one day at a time. Late demand waits (backlog) and is served first.
  function supplyChain({ demand, demandSd, supplierLead, transport: move, capacity, cover, stopDay = 0, stopDays = 0, surge = 0, surgeDay = 0, days = 180, seed = 1, holdRaw = 1, holdStock = 2, late = 10 }) {
    const r = rng(seed), raws = [], goods = [], held = [], hist = Array(10).fill(demand), series = [], orders = [], asks = [], S0 = demand * (move + 1 + cover), R0 = demand * (supplierLead + 1 + cover);
    let raw = R0, stock = S0, backlog = 0, book = 0, onTime = 0, cost = 0, made = 0; const take = (q, t) => { let x = 0; for (let i = q.length - 1; i >= 0; i--) if (q[i].day <= t) { x += q[i].q; q.splice(i, 1); } return x; };
    for (let t = 1; t <= days; t++) {
      const stopped = stopDays > 0 && t >= stopDay && t < stopDay + stopDays; raw += take(raws, t); stock += take(goods, t); if (!stopped) held.splice(0).forEach(q => raws.push({ day: t + supplierLead, q }));
      const ask = Math.max(0, demand * (surgeDay > 0 && t >= surgeDay ? 1 + surge : 1) + demandSd * normal(r)), old = Math.min(backlog, stock); stock -= old; backlog -= old; const now = Math.min(ask, stock); stock -= now; backlog += ask - now; onTime += now; asks.push(ask);
      hist.shift(); hist.push(ask); const mean10 = mean(hist), order = Math.max(0, mean10 * (move + 1 + cover) - (stock - backlog + sum(goods.map(g => g.q)) + book)); book += order; orders.push(order);
      const make = Math.min(capacity, raw, book); raw -= make; book -= make; made += make; if (make > 0) goods.push({ day: t + move, q: make });
      const need = Math.max(0, mean10 * (supplierLead + 1 + cover) + book - (raw + sum(raws.map(g => g.q)) + sum(held))); if (need > 0) stopped ? held.push(need) : raws.push({ day: t + supplierLead, q: need });
      cost += raw * holdRaw + stock * holdStock + backlog * late; series.push({ stock, backlog, raw, stopped });
    }
    const asked = sum(asks), v = sd(asks) ** 2; return { series, service: asked ? onTime / asked : 1, delay: asked ? sum(series.map(s => s.backlog)) / asked : 0, cost: cost / days, bullwhip: v > 1e-9 ? sd(orders) ** 2 / v : null, use: made / days / capacity, balance: S0 + made - sum(goods.map(g => g.q)) - stock + backlog - asked };
  }

  // ---------- Regression and classification ----------
  function ols(x, y) { const mx = mean(x), my = mean(y), sxx = sum(x.map(v => (v - mx) ** 2)), b = sxx ? sum(x.map((v, i) => (v - mx) * (y[i] - my))) / sxx : 0, a = my - b * mx, sse = sum(x.map((v, i) => (y[i] - a - b * v) ** 2)), sst = sum(y.map(v => (v - my) ** 2)); return { a, b, r2: sst ? 1 - sse / sst : 0, se: x.length > 2 && sxx ? Math.sqrt(sse / (x.length - 2) / sxx) : null }; }
  // Solves A x = b by elimination with row swaps.
  function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return null; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } } return M.map((r, i) => r[n] / r[i]); }
  // Logistic regression on standardised features, fitted by Newton's method with a small ridge penalty.
  function logistic(X, y, ridge = 1) {
    const k = X[0].length, mu = Array.from({ length: k }, (_, j) => mean(X.map(r => r[j]))), s = mu.map((_, j) => sd(X.map(r => r[j])) || 1), Z = X.map(r => [1, ...r.map((v, j) => (v - mu[j]) / s[j])]); let w = Array(k + 1).fill(0);
    for (let it = 0; it < 50; it++) { const p = Z.map(z => 1 / (1 + Math.exp(-sum(z.map((v, j) => v * w[j]))))), g = w.map((v, j) => sum(Z.map((z, i) => (p[i] - y[i]) * z[j])) + (j ? ridge * v : 0)), H = w.map((_, a) => w.map((_, b) => sum(Z.map((z, i) => p[i] * (1 - p[i]) * z[a] * z[b])) + (a === b ? (a ? ridge : 1e-9) : 0))), d = solve(H, g); if (!d) break; w = w.map((v, j) => v - d[j]); if (Math.max(...d.map(Math.abs)) < 1e-9) break; }
    const parts = r => r.map((v, j) => w[j + 1] * (v - mu[j]) / s[j]); return { w, mu, s, parts, predict: r => 1 / (1 + Math.exp(-(w[0] + sum(parts(r))))) };
  }
  // Chance that a random positive case scores above a random negative one.
  function auc(score, y) { const p = score.filter((_, i) => y[i]), n = score.filter((_, i) => !y[i]); return p.length && n.length ? sum(p.map(a => sum(n.map(b => a > b ? 1 : a === b ? .5 : 0)))) / (p.length * n.length) : null; }
  const confusion = (score, y, cut) => { const c = { hit: 0, falseAlarm: 0, miss: 0, clear: 0 }; score.forEach((s, i) => { c[s >= cut ? y[i] ? 'hit' : 'falseAlarm' : y[i] ? 'miss' : 'clear']++; }); return c; };

  // ---------- Seasonal smoothing and time-based validation ----------
  // Additive Holt-Winters with fixed weights. Needs two full years.
  function holtWinters(y, h, [a, b, g], m = 12) {
    let level = mean(y.slice(0, m)), trend = (mean(y.slice(m, 2 * m)) - level) / m, sse = 0; const season = y.slice(0, m).map((v, i) => v - (level + trend * (i - (m - 1) / 2))); level += trend * (m - 1) / 2;
    for (let t = m; t < y.length; t++) { const s = season[t % m], e = y[t] - (level + trend + s), old = level; sse += e * e; level = a * (y[t] - s) + (1 - a) * (level + trend); trend = b * (level - old) + (1 - b) * trend; season[t % m] = g * (y[t] - level) + (1 - g) * s; }
    return { sse, next: Array.from({ length: h }, (_, i) => Math.max(0, level + trend * (i + 1) + season[(y.length + i) % m])) };
  }
  // Holt's method: level and trend, both smoothed. Weights chosen on the visible months only.
  function holt(y, h, a, b) { let l = y[0], t = y[1] - y[0], sse = 0; for (let i = 1; i < y.length; i++) { const f = l + t; sse += (y[i] - f) ** 2; const old = l; l = a * y[i] + (1 - a) * f; t = b * (l - old) + (1 - b) * t; } return { sse, next: Array.from({ length: h }, (_, i) => Math.max(0, l + t * (i + 1))) }; }
  forecast['Moving trend (Holt)'] = (y, h) => { if (y.length < 4) return null; let best = { sse: Infinity }; for (const a of [.1, .2, .3, .5, .7, .9]) for (const b of [.05, .1, .2, .4]) { const r = holt(y, h, a, b); if (r.sse < best.sse) best = r; } return best.next; };
  forecast['Trend and season (Holt–Winters)'] = (y, h) => { if (y.length < 24) return null; let best = { sse: Infinity }; for (const a of [.05, .1, .2, .3, .5, .7]) for (const b of [.01, .05, .1, .2]) for (const g of [.05, .1, .2, .4]) { const r = holtWinters(y, h, [a, b, g]); if (r.sse < best.sse) best = r; } return best.next; };
  // Repeats the test from several start points. Every forecast uses only the months before it.
  function backtest(y, h, folds) {
    const starts = Array.from({ length: folds }, (_, k) => y.length - h * (k + 1)).filter(s => s >= 6).reverse();
    return { starts, rows: Object.entries(forecast).map(([name, f]) => { const runs = starts.map(s => [f(y.slice(0, s), h), y.slice(s, s + h)]); if (runs.some(r => !r[0])) return { name, skipped: true }; const p = runs.flatMap(r => r[0]), act = runs.flatMap(r => r[1]); return { name, last: runs.at(-1)[0], ...errors(act, p) }; }) };
  }

  // ---------- Text and CSV ----------
  // Reads comma, semicolon or tab separated text, with quoted cells.
  function parseCSV(text) {
    const first = text.split(/\r?\n/, 1)[0], sep = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
    const rows = [[]]; let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"' && !cell.trim()) { cell = ''; quoted = true; }
      else if (c === sep) { rows.at(-1).push(cell.trim()); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell.trim());
    return rows.filter(r => r.some(c => c !== ''));
  }
  // Quotes cells, and stops a spreadsheet from running text that starts like a formula.
  const toCSV = rows => rows.map(r => r.map(c => { let s = String(c ?? ''); if (typeof c !== 'number' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
  const Calc = { normPdf, normCdf, quantile, policyCost, bestPolicy, kpis, lp2, shadowPrices, lpWhole, transport, queue, queueSim, triangle, profitRisk, supplyChain, ols, solve, logistic, auc, confusion, holt, holtWinters, backtest, sum, mean, sd, normInv, reorder, eoq, abcxyz, rng, normal, simulate, smooth, bestAlpha, forecast, errors, scorecard, pricing, volumeNeeded, priceVolume, wilson, claimRates, partition, approximate, conflicts, settled, reducts, croston, demandPattern, windowCover, stockHealth, controlChart, priceVolumeMix, survival, betweenness, components, cutVertices, resolvingSet, gcd, zeroDivisorGraph, distances, graphProperties, softmax, correlation, parseCSV, toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calc; else root.Calc = Calc;
})(typeof window !== 'undefined' ? window : globalThis);
