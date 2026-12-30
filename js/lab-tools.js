// Interface code for the second set of lab tools. Shared helpers are in tools.js, formulas in calc.js.
const nums = (c, from = 1) => c.slice(from).map(x => x === '' ? NaN : Number(x));
const signed = x => (x > 0 ? '+' : '') + fmt(Math.round(x));

// ---------- Slow-moving parts ----------
if ($('tool-slow')) {
  let v = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!v || !W) { svg.innerHTML = ''; return; }
    const n = v.y.length, top = Math.max(...v.y) * 1.12 || 1, k = (W - 36) / n, Y = x => H - 24 - x / top * (H - 36), line = (p, c, d) => `<path d="M${p.map((x, i) => x === null ? null : `${(32 + (i + .5) * k).toFixed(1)} ${Y(x).toFixed(1)}`).filter(Boolean).join('L')}" fill="none" stroke="${c}" stroke-width="3" ${d ? 'stroke-dasharray="6 4"' : ''}/>`;
    svg.innerHTML = `<line x1="32" x2="${W - 4}" y1="${Y(0)}" y2="${Y(0)}" stroke="#8b99ad"/><text x="26" y="${Y(Math.max(...v.y)) + 5}" text-anchor="end" font-size="13" fill="#4c5a6e">${fmt(Math.max(...v.y))}</text><text x="26" y="${Y(0) + 5}" text-anchor="end" font-size="13" fill="#4c5a6e">0</text>` + v.y.map((x, i) => x ? `<rect x="${32 + i * k + k * .18}" y="${Y(x)}" width="${k * .64}" height="${Y(0) - Y(x)}" fill="#bcd3fb"/>` : '').join('') + line(v.sba, '#101b2b') + line(v.tsb, '#e2553f', 1) + `<text x="32" y="${H - 5}" font-size="13" fill="#4c5a6e">Month 1</text><text x="${W - 4}" y="${H - 5}" text-anchor="end" font-size="13" fill="#4c5a6e">Month ${n}</text>`;
  };
  const run = () => {
    const y = $('data').value.split(/[\s,;]+/).filter(Boolean).map(Number), a = Number($('alpha').value), lead = val('lead'), share = Number($('share').value);
    const bad = y.some(x => !(x >= 0)) ? 'Use numbers of 0 or more.' : y.length < 12 ? 'Add at least 12 months, including the months with zero demand.' : !y.some(Boolean) ? 'There is no demand in this history.' : !(Number.isInteger(lead) && lead >= 1 && lead <= y.length) ? `Lead time must be a whole number of months, from 1 to ${y.length}.` : '';
    fail(bad); if (bad) { v = null; ['verdict', 'advice', 'out'].forEach(i => { $(i).textContent = ''; }); $('table').innerHTML = ''; chart(); return; }
    const p = Calc.demandPattern(y), half = Math.floor(y.length / 2), se = y.map((_, i) => i ? Calc.smooth(y.slice(0, i), a).level : null), kinds = [['Last month repeated', { path: y.map((_, i) => i ? y[i - 1] : null), next: y.at(-1) }], ['Average of all months', { path: y.map((_, i) => i ? Calc.mean(y.slice(0, i)) : null), next: Calc.mean(y) }], ['Simple smoothing', { path: se, next: Calc.smooth(y, a).level }], ['Croston', Calc.croston(y, a)], ['Croston, corrected (SBA)', Calc.croston(y, a, 'sba')], ['TSB', Calc.croston(y, a, 'tsb')]];
    const rows = kinds.map(([n, r]) => { const idx = y.map((_, i) => i).filter(i => i >= half && r.path[i] !== null); return [n, r.next, idx.length ? Calc.errors(idx.map(i => y[i]), idx.map(i => r.path[i])) : null]; });
    const naive = rows[0][2]?.rmse; v = { y, sba: kinds[4][1].path, tsb: kinds[5][1].path }; const cover = Calc.windowCover(y, lead, share);
    $('verdict').textContent = `Pattern: ${p.name.toLowerCase()}. Demand comes about every ${fmt(p.adi)} months.`;
    $('advice').textContent = { Smooth: 'Ordinary forecasting and the reorder calculator suit this item.', Erratic: 'It sells often, but in uneven amounts. Forecast it normally and hold a larger buffer.', Intermittent: 'Order sizes are steady but the gaps are long. Croston-type methods fit this well.', Lumpy: 'Both gaps and sizes vary. No formula predicts this well, so decide how much a missing item would cost.' }[p.name];
    $('out').innerHTML = `<b>${fmt(cover)}</b>units would have covered demand in at least ${pct(share, 0)} of past ${lead}-month periods`;
    $('table').innerHTML = rows.map(([n, next, e]) => `<tr><td>${n}</td><td class="n">${next.toFixed(2)}</td><td class="n">${e ? e.rmse.toFixed(2) : '–'}</td><td class="n">${e && naive ? (e.rmse / naive).toFixed(2) : '–'}</td><td class="n">${e && Number.isFinite(e.bias) ? (e.bias > 0 ? '+' : '') + pct(e.bias, 0) : 'n/a'}</td></tr>`).join(''); chart();
  };
  remember('slow', ['data', 'alpha', 'lead', 'share'], run); watch('chart', chart); run();
}

// ---------- Is this month unusual? ----------
if ($('tool-signal')) {
  let v = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!v || !W) { svg.innerHTML = ''; return; }
    const lo = Math.min(v.lo, ...v.y), hi = Math.max(v.hi, ...v.y), s = hi - lo || 1, X = i => 12 + i / (v.y.length - 1) * (W - 24), Y = x => H - 30 - (x - lo) / s * (H - 56), ln = (y, c, d, t) => `<line x1="0" x2="${W}" y1="${Y(y)}" y2="${Y(y)}" stroke="${c}" stroke-width="2" ${d}/><text x="${W - 4}" y="${Y(y) - 6}" text-anchor="end" font-size="13" fill="#4c5a6e">${t} ${fmt(y)}</text>`;
    svg.innerHTML = `<rect x="0" y="${Y(v.hi)}" width="${W}" height="${Y(v.lo) - Y(v.hi)}" fill="#e6edfd" opacity=".6"/>` + ln(v.hi, '#2458e6', 'stroke-dasharray="6 5"', 'Upper') + ln(v.mean, '#2458e6', '', 'Average') + ln(v.lo, '#2458e6', 'stroke-dasharray="6 5"', 'Lower') + `<path d="M${v.y.map((x, i) => `${X(i)} ${Y(x)}`).join('L')}" fill="none" stroke="#101b2b" stroke-width="2"/>` + v.y.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x)}" r="${v.flags[i] ? 7 : 4.5}" fill="${v.flags[i] === 'outside' ? '#e2553f' : v.flags[i] ? '#d9a520' : '#101b2b'}"/>`).join('') + `<text x="4" y="${H - 6}" font-size="13" fill="#4c5a6e">First</text><text x="${W - 4}" y="${H - 6}" text-anchor="end" font-size="13" fill="#4c5a6e">Latest</text>`;
  };
  const run = () => {
    const y = $('data').value.split(/[\s,;]+/).filter(Boolean).map(Number), bad = y.some(x => !Number.isFinite(x)) ? 'Use numbers only, without thousands separators or % signs.' : y.length < 10 ? 'Add at least 10 values. With fewer, the limits are not reliable.' : '';
    fail(bad); if (bad) { v = null; $('verdict').textContent = $('say').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    v = { y, ...Calc.controlChart(y) }; const f = v.flags, last = f.at(-1), any = f.flatMap((x, i) => x ? [[i, x]] : []);
    $('verdict').textContent = last === 'outside' ? 'The latest value is unusual. Look for a cause.' : last === 'run' ? 'The level seems to have shifted. Look for a lasting change.' : any.length ? 'The latest value is ordinary, but earlier ones were not.' : 'Nothing unusual. These ups and downs are normal variation.';
    $('say').textContent = `Ordinary values fall between ${fmt(v.lo)} and ${fmt(v.hi)}.`;
    $('table').innerHTML = any.length ? any.map(([i, x]) => `<tr><td class="n">${i + 1}</td><td class="n">${fmt(y[i])}</td><td>${x === 'outside' ? 'Outside the limits' : 'Part of a run on one side of the average'}</td></tr>`).join('') : '<tr><td colspan="3">No signals</td></tr>'; chart();
  };
  remember('signal', ['data'], run); watch('chart', chart); run();
}

// ---------- Revenue variance ----------
if ($('tool-variance')) {
  let r = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!r || !W) { svg.innerHTML = ''; return; }
    const bars = [['Target', 0, r.target], ['Volume', r.target, r.target + r.volume], ['Mix', r.target + r.volume, r.target + r.volume + r.mix], ['Price', r.target + r.volume + r.mix, r.actual], ['Actual', 0, r.actual]], ends = bars.slice(1, 4).flatMap(b => [b[1], b[2]]), min = Math.min(...ends), max = Math.max(...ends), lo = Math.max(0, min - (max - min) * .8), Y = v => H - 34 - (v - lo) / (max - lo || 1) * (H - 74), k = W / 5;
    svg.innerHTML = bars.map(([n, a, b], i) => { const e = i === 0 || i === 4, y1 = Y(Math.max(a, b)), y2 = e ? H - 34 : Y(Math.min(a, b)); return `<rect x="${i * k + k * .14}" y="${y1}" width="${k * .72}" height="${Math.max(2, y2 - y1)}" fill="${e ? '#101b2b' : b >= a ? '#2458e6' : '#ff7d63'}"/><text x="${i * k + k / 2}" y="${y1 - 8}" text-anchor="middle" font-size="${W < 420 ? 12 : 14}" font-weight="700" fill="#101b2b">${e ? money(b) : signed(b - a)}</text><text x="${i * k + k / 2}" y="${H - 12}" text-anchor="middle" font-size="14" fill="#4c5a6e">${n}</text>`; }).join('');
  };
  const run = () => {
    const bad = [], rows = Calc.parseCSV($('data').value).flatMap((c, i) => { const [tu, tp, au, ap] = nums(c); if (i === 0 && Number.isNaN(tu)) return []; if (!c[0] || c.length !== 5 || !(tu >= 0) || !(tp > 0) || !(au >= 0) || !(ap >= 0)) { bad.push(i + 1); return []; } return [{ name: c[0], tu, tp, au, ap }]; }), none = rows.length > 0 && !Calc.sum(rows.map(x => x.tu));
    fail(bad.length ? `Skipped row ${bad.join(', ')}: each row needs a name and four numbers, with a target price above 0.` : none ? 'At least one product needs a unit target.' : rows.length ? '' : 'Add at least one product.');
    r = rows.length && !none ? Calc.priceVolumeMix(rows) : null; if (!r) { $('verdict').textContent = $('say').textContent = ''; $('table').innerHTML = ''; advice([]); chart(); return; }
    const parts = [['volume', 'the number of units sold'], ['mix', 'the mix of products'], ['price', 'the prices charged']], big = parts.reduce((p, q) => Math.abs(r[q[0]]) > Math.abs(r[p[0]]) ? q : p);
    $('verdict').textContent = Math.abs(r.gap) < .5 && Math.abs(r[big[0]]) < .5 ? 'Revenue is on target.' : `Revenue is ${money(Math.abs(r.gap))} ${r.gap < 0 ? 'below' : 'above'} target. The largest effect is ${big[1]} (${signed(r[big[0]])}).`;
    const low = [...r.rows].sort((a, b) => a.gap - b.gap)[0], hint = { volume: r.volume < 0 ? 'Fewer units were sold than planned. Look at demand, availability and lost customers.' : 'Volume carried the result. Check if lower prices or one large order explain it.', mix: r.mix < 0 ? 'Sales moved to cheaper products. Look at sales incentives, and at what stopped buyers of the expensive ones.' : 'Sales moved to more expensive products. Find out why, and repeat it.', price: r.price < 0 ? 'Prices were below plan. Review who can give discounts, and what they brought in return.' : 'Prices were above plan. Check if they cost volume.' };
    advice([hint[big[0]], ...(low.gap < -.5 ? [`${low.name} has the largest gap (${signed(low.gap)}). Start there.`] : []), 'Compare margins too. A revenue gap in a product with a low margin costs little profit.']);
    $('say').textContent = `${signed(r.volume)} from volume, ${signed(r.mix)} from mix and ${signed(r.price)} from price.`;
    $('table').innerHTML = [...r.rows].sort((a, b) => a.gap - b.gap).map(x => `<tr><td>${esc(x.name)}</td>${['volume', 'mix', 'price', 'gap'].map(k => `<td class="n ${x[k] < -.5 ? 'down' : ''}">${k === 'gap' ? `<b>${signed(x[k])}</b>` : signed(x[k])}</td>`).join('')}</tr>`).join(''); chart();
  };
  const save = remember('variance', ['data'], run);
  tableTools($('data'), $('error'), () => [['Product', 'Volume', 'Mix', 'Price', 'Total gap'], ...(r ? r.rows : []).map(x => [x.name, x.volume, x.mix, x.price, x.gap].map(a => typeof a === 'number' ? +a.toFixed(2) : a))], 'revenue-variance.csv', () => { save(); run(); }); watch('chart', chart); run();
}

// ---------- Time to failure ----------
if ($('tool-survival')) {
  let k = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!k || !W) { svg.innerHTML = ''; return; }
    const X = t => 42 + t / (k.last || 1) * (W - 54), Y = s => 14 + (1 - s) * (H - 46), step = f => { let d = `M${X(0)} ${Y(1)}`; k.steps.forEach(s => { d += `H${X(s.t)}V${Y(s[f])}`; }); return d + `H${X(k.last)}`; };
    const up = step('high'), pts = [[0, 1], ...k.steps.flatMap((s, i) => [[s.t, i ? k.steps[i - 1].low : 1], [s.t, s.low]]), [k.last, k.steps.at(-1)?.low ?? 1]].reverse();
    svg.innerHTML = `<path d="${up}L${pts.map(([t, s]) => `${X(t)} ${Y(s)}`).join('L')}Z" fill="#e6edfd"/>` + [0, .5, 1].map(s => `<line x1="42" x2="${W - 12}" y1="${Y(s)}" y2="${Y(s)}" stroke="#d8dde5"/><text x="36" y="${Y(s) + 5}" text-anchor="end" font-size="13" fill="#4c5a6e">${s * 100}%</text>`).join('') + `<path d="${step('S')}" fill="none" stroke="#2458e6" stroke-width="3"/>`
      + (k.ask <= k.last ? `<line x1="${X(k.ask)}" x2="${X(k.ask)}" y1="14" y2="${H - 32}" stroke="#e2553f" stroke-width="2" stroke-dasharray="5 4"/>` : '') + `<text x="42" y="${H - 8}" font-size="13" fill="#4c5a6e">Age 0</text><text x="${W - 12}" y="${H - 8}" text-anchor="end" font-size="13" fill="#4c5a6e">Age ${fmt(k.last)}</text>`;
  };
  const run = () => {
    const bad = [], ask = val('ask'), rows = Calc.parseCSV($('data').value).flatMap((c, i) => { const [t, failed, working] = nums(c, 0); if (i === 0 && Number.isNaN(t)) return []; if (c.length !== 3 || !(t >= 0) || ![failed, working].every(x => Number.isInteger(x) && x >= 0)) { bad.push(i + 1); return []; } return [{ t, failed, working }]; }), units = Calc.sum(rows.map(r => r.failed + r.working)), f = Calc.sum(rows.map(r => r.failed));
    fail(bad.length ? `Skipped row ${bad.join(', ')}: each row needs an age and two whole numbers.` : !units ? 'Add at least one unit.' : !(ask >= 0) ? 'The age to check must be 0 or more.' : '');
    if (!units || !(ask >= 0)) { k = null; $('verdict').textContent = $('say').textContent = $('naive').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    k = { ...Calc.survival(rows), ask };
    $('verdict').textContent = ask > k.last ? `The data stops at age ${fmt(k.last)}, so it says nothing about age ${fmt(ask)}.` : `About ${pct(k.at(ask), 0)} of units are expected to work past age ${fmt(ask)}.`;
    $('say').textContent = k.median === null ? 'Fewer than half are expected to fail within the ages seen, so a typical life cannot be given.' : `Half are expected to fail by age ${fmt(k.median)}.`;
    $('naive').textContent = `${f} of ${units} units have failed so far (${pct(f / units, 0)}). That simple share ignores how young many of the working units are.`;
    $('table').innerHTML = k.steps.map(s => `<tr><td class="n">${fmt(s.t)}</td><td class="n">${fmt(s.risk)}</td><td class="n">${fmt(s.failed)}</td><td class="n">${pct(s.S)}</td><td class="n">${pct(s.low, 0)} to ${pct(s.high, 0)}</td></tr>`).join('') || '<tr><td colspan="5">No failures yet</td></tr>'; chart();
  };
  const save = remember('survival', ['data', 'ask'], run);
  tableTools($('data'), $('error'), () => [['Age', 'At risk', 'Failed', 'Still working', 'Low', 'High'], ...(k ? k.steps : []).map(s => [s.t, s.risk, s.failed, +s.S.toFixed(4), +s.low.toFixed(4), +s.high.toFixed(4)])], 'survival.csv', () => { save(); run(); }); watch('chart', chart); run();
}

// ---------- Network explorer ----------
if ($('tool-network')) {
  let out = [], g = null, chosen = null;
  // Simple spring layout with a fixed start, so the same network always looks the same.
  const layout = (v, e) => {
    const p = v.map((_, i) => { const a = i / v.length * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }), id = new Map(v.map((x, i) => [x, i])), k = 1.6 / Math.sqrt(v.length);
    for (let s = 0; s < 300; s++) { const f = p.map(([x, y]) => [-x * .02, -y * .02]), push = (i, j, m) => { const dx = p[i][0] - p[j][0], dy = p[i][1] - p[j][1], d = Math.max(.01, Math.hypot(dx, dy)), q = m(d) / d; f[i][0] += dx * q; f[i][1] += dy * q; f[j][0] -= dx * q; f[j][1] -= dy * q; }; for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) push(i, j, d => k * k / d); e.forEach(([a, b]) => push(id.get(a), id.get(b), d => -d * d / k)); const t = .12 * (1 - s / 300); p.forEach((q, i) => { const d = Math.max(.001, Math.hypot(...f[i])); q[0] += f[i][0] / d * Math.min(d, t); q[1] += f[i][1] / d * Math.min(d, t); }); }
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), sc = (a, l, r) => { const lo = Math.min(...a), w = Math.max(...a) - lo || 1; return x => l + (x - lo) / w * (r - l); }, X = sc(xs, 55, 505), Y = sc(ys, 35, 365); return new Map(v.map((x, i) => [x, [X(p[i][0]), Y(p[i][1])]]));
  };
  const draw = () => {
    if (!g) { $('net').innerHTML = ''; return; } const max = Math.max(...out.map(r => r.between), .001), near = chosen ? new Set(g.e.filter(p => p.includes(chosen)).flat()) : null;
    $('net').innerHTML = g.e.map(([a, b]) => { const [p, q] = [g.at.get(a), g.at.get(b)], on = chosen && (a === chosen || b === chosen); return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${on ? '#101b2b' : '#8b99ad'}" stroke-width="${on ? 4 : 2}"/>`; }).join('') + out.map(r => { const [x, y] = g.at.get(r.name); return `<g opacity="${near && !near.has(r.name) ? .35 : 1}"><circle cx="${x}" cy="${y}" r="${9 + r.between / max * 13}" fill="${r.cut ? '#ff7d63' : '#bcd3fb'}" stroke="#101b2b" stroke-width="2.5"/><text x="${x}" y="${y - 14 - r.between / max * 13}" text-anchor="middle" font-size="14" font-weight="700" fill="#101b2b" paint-order="stroke" stroke="#fff" stroke-width="4">${esc(r.name.length > 14 ? r.name.slice(0, 13) + '…' : r.name)}</text></g>`; }).join('');
  };
  const run = () => {
    const bad = [], seen = new Set(), v = [], e = []; const put = x => { if (!v.includes(x)) v.push(x); };
    Calc.parseCSV($('data').value).forEach((c, i) => { if (c.length !== 2 || !c[0] || !c[1] || c[0] === c[1]) { bad.push(i + 1); return; } const k = JSON.stringify([...c].sort()); put(c[0]); put(c[1]); if (!seen.has(k)) { seen.add(k); e.push([c[0], c[1]]); } });
    const big = v.length > 60; fail(big ? 'Please use 60 points or fewer.' : bad.length ? `Skipped row ${bad.join(', ')}: each row needs two different names, separated by a comma.` : v.length ? '' : 'Add at least one connection.');
    if (!v.length || big) { g = null; out = []; $('verdict').textContent = ''; $('props').innerHTML = $('table').innerHTML = ''; draw(); return; }
    const D = Calc.distances(v, e), B = Calc.betweenness(v, e), cut = Calc.cutVertices(v, e), parts = Calc.components(v, e), P = Calc.graphProperties(v, e); if (!v.includes(chosen)) chosen = null;
    out = v.map(x => ({ name: x, links: e.filter(p => p.includes(x)).length, between: B.get(x), avg: D.get(x).size > 1 ? Calc.sum([...D.get(x).values()]) / (D.get(x).size - 1) : 0, cut: cut.includes(x) })).sort((a, b) => b.between - a.between || b.links - a.links); g = { v, e, at: layout(v, e) };
    $('verdict').textContent = cut.length ? `${cut.length === 1 ? 'One weak point' : cut.length + ' weak points'}: ${cut.join(', ')}. Losing ${cut.length === 1 ? 'it' : 'any of them'} splits the network.` : 'No single point splits this network.';
    $('props').innerHTML = [['Points', v.length], ['Connections', e.length], ['Separate parts', parts.length], ['Longest shortest path', P.connected ? P.diameter : 'not connected'], ['Density', P.density.toFixed(2)]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    $('table').innerHTML = out.map(r => `<tr><td><button class="link" type="button" data-n="${esc(r.name)}" aria-pressed="${r.name === chosen}">${esc(r.name)}</button></td><td class="n">${r.links}</td><td class="n">${r.between.toFixed(1)}</td><td class="n">${r.avg.toFixed(2)}</td><td>${r.cut ? 'Yes' : 'No'}</td></tr>`).join(''); draw();
  };
  $('table').addEventListener('click', e => { const b = e.target.closest('button[data-n]'); if (!b) return; chosen = chosen === b.dataset.n ? null : b.dataset.n; $('table').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.n === chosen))); draw(); });
  const save = remember('network', ['data'], run);
  tableTools($('data'), $('error'), () => [['Point', 'Connections', 'Betweenness', 'Average distance', 'Weak point'], ...out.map(r => [r.name, r.links, +r.between.toFixed(3), +r.avg.toFixed(3), r.cut ? 'Yes' : 'No'])], 'network.csv', () => { save(); run(); }); run();
}

// ---------- Reduct finder ----------
if ($('tool-reducts')) {
  let rules = [];
  const run = () => {
    const t = Calc.parseCSV($('data').value), h = t[0] || [], n = h.length - 2, rows = t.slice(1), odd = rows.flatMap((r, i) => r.length !== h.length || r.some(c => c === '') ? [i + 2] : []);
    const bad = n < 1 ? 'The first row needs a name column, at least one fact and a decision in the last column.' : n > 10 ? 'Please use 10 fact columns or fewer.' : rows.length < 2 ? 'Add at least two rows of data.' : rows.length > 1000 ? 'Please use 1,000 rows or fewer.' : odd.length ? `Fill every cell in row ${odd.slice(0, 8).join(', ')}.` : '';
    fail(bad); if (bad) { rules = []; $('verdict').textContent = $('say').textContent = ''; $('sets').innerHTML = $('table').innerHTML = $('drop').innerHTML = ''; return; }
    const A = Array.from({ length: n }, (_, i) => i + 1), d = n + 1, all = Calc.settled(rows, A, d), R = Calc.reducts(rows, A, d), core = A.filter(a => R.every(r => r.includes(a))), used = A.filter(a => R.some(r => r.includes(a))), names = a => a.map(i => h[i]).join(', ') || 'none', best = R[0];
    $('verdict').textContent = !best.length ? all ? `Every row has the same “${h[d]}”, so no fact is needed.` : 'These facts settle none of the decisions.' : best.length === n ? 'Every column is needed. None can be removed.' : `${best.length} of ${n} columns are enough: ${names(best)}.`;
    $('say').textContent = all === rows.length ? 'The facts explain every decision in the table.' : `The facts settle ${all} of ${rows.length} decisions. The other ${rows.length - all} rows look the same as a row with a different decision.`;
    $('sets').innerHTML = R.slice(0, 8).map(r => `<li style="background:#e6edfd">{${esc(names(r))}}</li>`).join('') + (R.length > 8 ? `<li>and ${R.length - 8} more</li>` : '');
    const many = A.filter(a => rows.length > 5 && new Set(rows.map(r => r[a])).size > rows.length * .6);
    $('drop').innerHTML = `<dt>In every reduct (the core)</dt><dd>${esc(names(core))}</dd><dt>In no reduct</dt><dd>${esc(names(A.filter(a => !used.includes(a))))}</dd>` + (many.length ? `<dt>Check these</dt><dd>${esc(names(many))}: nearly every row has its own value. Group the values first, such as low, medium and high.</dd>` : '');
    rules = best.length ? Calc.partition(rows, best).filter(g => new Set(g.map(i => rows[i][d])).size === 1).map(g => ({ when: best.map(a => `${h[a]} is ${rows[g[0]][a]}`).join(' and '), then: rows[g[0]][d], n: g.length })).sort((a, b) => b.n - a.n) : [];
    $('table').innerHTML = rules.slice(0, 40).map(r => `<tr><td>${esc(r.when)}</td><td><b>${esc(r.then)}</b></td><td class="n">${r.n}</td></tr>`).join('');
  };
  const save = remember('reducts', ['data'], run);
  tableTools($('data'), $('error'), () => [['When', 'Then', 'Rows'], ...rules.map(r => [r.when, r.then, r.n])], 'rules.csv', () => { save(); run(); }); run();
}
