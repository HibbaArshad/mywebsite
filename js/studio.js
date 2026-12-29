// Interface code for the studio tools: dashboard, optimisation, simulation, data and machine learning.
// Shared helpers are in tools.js, formulas in calc.js.
const path = p => 'M' + p.map(a => a.map(v => v.toFixed(1)).join(' ')).join('L');
const text = (x, y, t, a = 'start', c = '#4c5a6e', extra = '') => `<text x="${x}" y="${y}" text-anchor="${a}" font-size="13" fill="${c}" ${extra}>${t}</text>`;
const short = n => Math.abs(n) >= 1e6 ? fmt(n / 1e6) + 'M' : Math.abs(n) >= 1e4 ? fmt(Math.round(n / 1e3)) + 'k' : fmt(Math.round(n * 10) / 10);

// ---------- KPI dashboard ----------
if ($('tool-dashboard')) {
  let rows = [], k = null; const names = () => [...new Set(rows.map(r => r.group))].sort();
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!k || !W || !k.months.length) { svg.innerHTML = ''; return; }
    const m = k.months, top = Math.max(...m.flatMap(x => [x.revenue, x.target])) * 1.1 || 1, w = (W - 54) / m.length, Y = v => H - 28 - v / top * (H - 42);
    svg.innerHTML = [0, .5, 1].map(f => { const v = top / 1.1 * f; return `<line x1="50" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d8dde5"/>${text(44, Y(v) + 5, short(v), 'end')}`; }).join('') + m.map((x, i) => `<rect x="${54 + i * w + w * .16}" y="${Y(x.revenue)}" width="${w * .68}" height="${Y(0) - Y(x.revenue)}" fill="${x.revenue < x.target ? '#ff7d63' : '#2458e6'}"/><line x1="${54 + i * w + w * .06}" x2="${54 + i * w + w * .94}" y1="${Y(x.target)}" y2="${Y(x.target)}" stroke="#101b2b" stroke-width="3"/>` + (i % Math.ceil(m.length / Math.max(2, Math.floor(W / 75))) ? '' : text(54 + i * w + w / 2, H - 8, x.name, 'middle'))).join('');
  };
  const run = () => {
    const bad = []; rows = Calc.parseCSV($('data').value).flatMap((c, i) => { const [revenue, cost, target] = c.slice(2).map(x => x === '' ? NaN : Number(x)); if (i === 0 && Number.isNaN(revenue)) return []; if (c.length !== 5 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(c[0]) || !c[1] || [revenue, cost, target].some(x => !(x >= 0))) { bad.push(i + 1); return []; } return [{ month: c[0], group: c[1], revenue, cost, target }]; });
    const old = $('group').value; $('group').innerHTML = '<option value="">All categories</option>' + names().map(n => `<option>${esc(n)}</option>`).join(''); if (names().includes(old)) $('group').value = old;
    const p = val('dprice'), c = val('dcost'), no = !(p > -100) || !(c > -100);
    fail(no ? 'Changes must be above -100%.' : bad.length ? `Skipped row ${bad.slice(0, 8).join(', ')}: use YYYY-MM, a category, and revenue, cost and target as plain numbers.` : rows.length ? '' : 'Add at least one row of data.');
    k = rows.length && !no ? Calc.kpis(rows, Number($('months').value), { group: $('group').value, price: p / 100, cost: c / 100 }) : null;
    if (!k) { $('tiles').innerHTML = $('bars').innerHTML = $('table').innerHTML = $('notes').innerHTML = ''; $('verdict').textContent = ''; chart(); return; }
    const n = k.now, d = x => k.growth(x), tag = (v, good = 1) => v === null ? 'no earlier period' : `<span class="${v * good >= 0 ? 'up' : 'down'}">${v >= 0 ? '+' : ''}${pct(v)}</span> on the period before`;
    $('tiles').innerHTML = [['Revenue', short(n.revenue), tag(d('revenue'))], ['Profit', short(n.profit), tag(k.prev && k.prev.profit > 0 ? d('profit') : null)], ['Profit margin', n.margin === null ? '–' : pct(n.margin), k.prev && k.prev.margin !== null && n.margin !== null ? `${pct(k.prev.margin)} before` : 'no earlier period'], ['Target reached', n.attained === null ? '–' : pct(n.attained), n.attained === null ? 'no target' : `${n.revenue >= n.target ? '+' : ''}${short(n.revenue - n.target)}`]].map(([a, b, x]) => `<div>${a}<b>${b}</b><span>${x}</span></div>`).join('');
    const max = Math.max(...k.groups.map(g => Math.abs(g.profit)), 1); $('bars').innerHTML = k.groups.map(g => `<div class="${g.profit < 0 ? 'hot' : ''}"><span><b>${esc(g.name)}</b><b>${short(g.profit)} (${g.margin === null ? '–' : pct(g.margin, 0)})</b></span><i style="width:${Math.abs(g.profit) / max * 100}%"></i></div>`).join('');
    const miss = k.months.filter(m => m.revenue < m.target), low = [...k.groups].filter(g => g.margin !== null).sort((a, b) => a.margin - b.margin)[0], gap = k.prev ? [n.revenue - k.prev.revenue, n.cost - k.prev.cost] : null;
    $('verdict').textContent = n.attained === null ? `Revenue is ${short(n.revenue)}.` : n.attained >= 1 ? `Revenue is ${pct(n.attained - 1)} above target.` : `Revenue is ${pct(1 - n.attained)} below target.`;
    $('notes').innerHTML = [miss.length ? `${miss.length} of ${k.months.length} months missed the target: ${miss.map(m => m.name).slice(0, 6).join(', ')}${miss.length > 6 ? ' and more' : ''}.` : 'Every month reached its target.', gap && (gap[1] > gap[0] ? `Costs changed by ${short(gap[1])} and revenue by ${short(gap[0])}, so profit fell.` : `Revenue changed by ${short(gap[0])} and costs by ${short(gap[1])}, so profit did not fall.`), k.groups.length > 1 && low && `${low.name} has the lowest margin, ${pct(low.margin, 0)}.`].filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('');
    $('table').innerHTML = k.months.map(m => `<tr><td>${m.name}</td><td class="n">${money(m.revenue)}</td><td class="n">${money(m.target)}</td><td class="n">${money(m.cost)}</td><td class="n">${money(m.profit)}</td><td class="n">${m.margin === null ? '–' : pct(m.margin)}</td></tr>`).join(''); chart();
  };
  const save = remember('dashboard', ['data', 'months', 'group', 'dprice', 'dcost'], run);
  tableTools($('data'), $('error'), () => [['Month', 'Revenue', 'Target', 'Cost', 'Profit', 'Margin'], ...(k ? k.months : []).map(m => [m.name, m.revenue, m.target, m.cost, m.profit, m.margin].map(x => typeof x === 'number' ? +x.toFixed(4) : x))], 'dashboard.csv', () => { save(); run(); }); watch('chart', chart); run();
}

// ---------- Linear programming ----------
if ($('tool-lp')) {
  let v = null; const palette = ['#2458e6', '#c2410c', '#0e7490', '#7c3aed', '#4d7c0f', '#be185d'];
  const clip = (poly, a, b, c) => { const out = [], f = p => a * p[0] + b * p[1] - c; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], u = f(p), w = f(q); if (u <= 1e-9) out.push(p); if ((u < -1e-9 && w > 1e-9) || (u > 1e-9 && w < -1e-9)) { const t = u / (u - w); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } }); return out; };
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!v || !W) { svg.innerHTML = ''; return; }
    const hit = (l, k) => { const d = k ? l.b : l.a; return d ? l.c / d : 0; }, mx = Math.max(1, ...v.cons.map(l => hit(l, 0)).filter(x => x > 0), ...v.r.corners.map(p => p[0])) * 1.08, my = Math.max(1, ...v.cons.map(l => hit(l, 1)).filter(x => x > 0), ...v.r.corners.map(p => p[1])) * 1.08, X = x => 44 + x / mx * (W - 60), Y = y => H - 34 - y / my * (H - 50); let box = [[0, 0], [mx, 0], [mx, my], [0, my]];
    v.cons.forEach(l => { box = l.op === '<=' ? clip(box, l.a, l.b, l.c) : clip(box, -l.a, -l.b, -l.c); });
    const line = (a, b, c) => { const p = []; if (b) { [0, mx].forEach(x => { const y = (c - a * x) / b; if (y >= -1e-9 && y <= my + 1e-9) p.push([x, y]); }); } if (a) { [0, my].forEach(y => { const x = (c - b * y) / a; if (x >= -1e-9 && x <= mx + 1e-9) p.push([x, y]); }); } return p.length > 1 ? p.sort((s, t) => s[0] - t[0] || s[1] - t[1]).filter((_, i, z) => i === 0 || i === z.length - 1) : null; };
    svg.innerHTML = (box.length > 2 ? `<path d="${path(box.map(p => [X(p[0]), Y(p[1])]))}Z" fill="#d5e1fc"/>` : '') + `<path d="M44 12V${H - 34}H${W - 8}" fill="none" stroke="#101b2b" stroke-width="2"/>` + v.cons.map((l, i) => { const p = line(l.a, l.b, l.c); return p ? `<path d="${path(p.map(z => [X(z[0]), Y(z[1])]))}" stroke="${palette[i % 6]}" stroke-width="3" fill="none"/>` : ''; }).join('')
      + (v.r.status === 'optimal' ? (() => { const p = line(v.obj[0], v.obj[1], v.r.value); return p ? `<path d="${path(p.map(z => [X(z[0]), Y(z[1])]))}" stroke="#101b2b" stroke-width="2" stroke-dasharray="6 5" fill="none"/>` : ''; })() : '') + v.r.corners.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="#fff" stroke="#101b2b" stroke-width="2"/>`).join('') + (v.r.status === 'optimal' ? `<circle cx="${X(v.r.best[0])}" cy="${Y(v.r.best[1])}" r="9" fill="#ff7d63" stroke="#101b2b" stroke-width="3"/>` : '') + text(W - 10, H - 10, esc(v.nx), 'end') + text(48, 14, esc(v.ny)) + text(38, H - 32, '0', 'end') + text(X(mx / 1.08), H - 14, short(mx / 1.08), 'middle') + text(38, Y(my / 1.08) + 4, short(my / 1.08), 'end');
  };
  const run = () => {
    const nx = $('nx').value.trim() || 'x', ny = $('ny').value.trim() || 'y', obj = [val('ox'), val('oy')], max = $('goal').value === 'max', bad = [], cons = Calc.parseCSV($('data').value).flatMap((c, i) => { const a = c[1] === '' ? NaN : Number(c[1]), b = c[2] === '' ? NaN : Number(c[2]), op = { '<=': '<=', '≤': '<=', '>=': '>=', '≥': '>=' }[c[3]], k = c[4] === '' ? NaN : Number(c[4]); if (c.length !== 5 || !c[0] || !op || ![a, b, k].every(Number.isFinite) || (!a && !b)) { bad.push(i + 1); return []; } return [{ name: c[0], a, b, op, c: k }]; });
    const no = !obj.every(Number.isFinite) || (!obj[0] && !obj[1]) ? 'Give at least one of the two values in the goal.' : cons.length > 8 ? 'Please use 8 limits or fewer.' : bad.length ? `Check line ${bad.join(', ')}: name, amount per ${nx}, amount per ${ny}, <= or >=, limit.` : cons.length ? '' : 'Add at least one limit.';
    fail(no); if (no) { v = null; $('verdict').textContent = $('say').textContent = $('whole').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    const r = Calc.lp2(obj, cons, max); v = { nx, ny, obj, cons, r }; const num2 = x => fmt(Math.round(x * 100) / 100);
    if (r.status !== 'optimal') { $('verdict').textContent = r.status === 'infeasible' ? 'No plan meets every limit.' : 'There is no best plan: the result can grow without end.'; $('say').textContent = r.status === 'infeasible' ? 'At least two limits contradict each other. Relax one and try again.' : 'A limit is probably missing.'; $('whole').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    $('verdict').textContent = `Best plan: ${num2(r.best[0])} ${nx} and ${num2(r.best[1])} ${ny}, for a total of ${num2(r.value)}.`; $('say').textContent = r.ties.length > 1 ? 'Another corner is equally good, and so is every plan between them.' : `The model checked ${r.corners.length} corners of the allowed region. A best plan is always at a corner.`;
    const w = Calc.lpWhole(obj, cons, max), frac = r.best.some(x => Math.abs(x - Math.round(x)) > 1e-6); $('whole').textContent = !frac ? '' : w ? `In whole units: ${w.point[0]} ${nx} and ${w.point[1]} ${ny}, for ${num2(w.value)}. Simply rounding can break a limit or miss this plan.` : 'A whole-unit answer could not be checked for a region this large.';
    const sh = Calc.shadowPrices(obj, cons, max); $('table').innerHTML = cons.map((l, i) => { const used = l.a * r.best[0] + l.b * r.best[1]; return `<tr><td><span class="dot" style="background:${palette[i % 6]}"></span>${esc(l.name)}</td><td class="n">${num2(used)} ${l.op === '<=' ? 'of' : 'against'} ${num2(l.c)}</td><td class="n">${r.slack[i] < 1e-6 ? '<b>none</b>' : num2(r.slack[i])}</td><td class="n">${sh[i] === null ? 'no plan' : Math.abs(sh[i]) < 1e-6 ? '0' : num2(sh[i])}</td></tr>`; }).join(''); chart();
  };
  remember('lp', ['nx', 'ny', 'ox', 'oy', 'goal', 'data'], run); watch('chart', chart); run();
}

// ---------- Monte Carlo ----------
if ($('tool-risk')) {
  let r = null, seed = 1; const keys = ['units', 'price', 'cost', 'fixed'], label = { units: 'Units sold', price: 'Selling price', cost: 'Unit cost', fixed: 'Fixed costs' }, ids = keys.flatMap(k => ['lo', 'mid', 'hi'].map(s => `${k}-${s}`));
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!r || !W) { svg.innerHTML = ''; return; }
    const a = r.sorted, lo = a[0], hi = a.at(-1), n = 40, w = (hi - lo) / n || 1, bins = Array(n).fill(0); a.forEach(x => bins[Math.min(n - 1, Math.floor((x - lo) / w))]++); const top = Math.max(...bins), X = x => (x - lo) / (w * n) * W, Y = c => H - 30 - c / top * (H - 56);
    svg.innerHTML = bins.map((c, i) => { const mid = lo + (i + .5) * w; return `<rect x="${X(lo + i * w) + .8}" y="${Y(c)}" width="${Math.max(1, W / n - 1.6)}" height="${H - 30 - Y(c)}" fill="${mid < 0 ? '#ff7d63' : '#67d4ee'}"/>`; }).join('') + [['5%', r.p5], ['Middle', r.p50], ['95%', r.p95]].map(([t, x], i) => `<line x1="${X(x)}" x2="${X(x)}" y1="24" y2="${H - 30}" stroke="#fff" stroke-width="2" stroke-dasharray="${i === 1 ? '' : '5 4'}"/>${text(X(x), 16, t, 'middle', '#fff')}`).join('') + text(2, H - 8, short(lo), 'start', '#cbd5e3') + text(W - 2, H - 8, short(hi), 'end', '#cbd5e3');
  };
  const run = () => {
    const input = Object.fromEntries(keys.map(k => [k, ['lo', 'mid', 'hi'].map(s => val(`${k}-${s}`))])), wrong = keys.find(k => { const [a, b, c] = input[k]; return !(a >= 0 && a <= b && b <= c); }), goal = val('goal'), bad = wrong ? `${label[wrong]}: enter low, likely and high values of 0 or more, in rising order.` : !Number.isFinite(goal) ? 'Enter a profit goal.' : '';
    fail(bad); if (bad) { r = null; ['loss', 'mean', 'range'].forEach(i => { $(i).textContent = '–'; }); $('say').textContent = $('reach').textContent = $('point').textContent = ''; $('drivers').innerHTML = ''; chart(); return; }
    r = Calc.profitRisk(input, Number($('runs').value), seed); const p = input.units[1] * (input.price[1] - input.cost[1]) - input.fixed[1];
    $('loss').textContent = pct(r.loss); $('mean').textContent = short(Math.round(r.mean)); $('range').textContent = `${short(r.p5)} to ${short(r.p95)}`; $('say').textContent = `In 9 of 10 simulated futures, profit falls between ${short(r.p5)} and ${short(r.p95)}.`;
    $('reach').textContent = `Chance of reaching ${short(goal)} or more: ${pct(r.sorted.filter(x => x >= goal).length / r.sorted.length)}.`; $('point').textContent = `Using only the “likely” values gives ${short(p)}. ${Math.abs(p - r.mean) < Math.abs(r.mean) * .02 ? 'That is close to the average, but it hides the risk.' : `The average is ${short(Math.round(r.mean))}, because the low and high values are not equally far away.`}`;
    $('drivers').innerHTML = r.drivers.map(d => `<div class="${d.r < 0 ? 'hot' : ''}"><span><b>${label[d.name]}</b><b>${d.r > 0 ? '+' : ''}${d.r.toFixed(2)}</b></span><i style="width:${Math.abs(d.r) * 100}%"></i></div>`).join(''); chart();
  };
  remember('risk', [...ids, 'goal', 'runs'], run); $('again').addEventListener('click', () => { seed++; run(); }); watch('chart', chart); run();
}

// ---------- Supply chain scenarios ----------
if ($('tool-supply')) {
  const ids = ['lead', 'capacity', 'cover', 'vary', 'stop', 'surge'], unit = { lead: ' days', capacity: ' a day', cover: ' days', vary: '%', stop: ' days', surge: '%' }, base = { demand: 100, transport: 2, stopDay: 60, surgeDay: 60, days: 180 }; let s = null, day = 60, timer = 0;
  const read = v => ({ ...base, supplierLead: v.lead, capacity: v.capacity, cover: v.cover, demandSd: v.vary, stopDays: v.stop, surge: v.surge / 100 }), first = read(Object.fromEntries(ids.map(i => [i, Number($(i).defaultValue)]))), many = p => { const r = Array.from({ length: 60 }, (_, i) => Calc.supplyChain({ ...p, seed: i + 1 })), m = k => Calc.mean(r.map(x => x[k])); return { service: m('service'), delay: m('delay'), cost: m('cost'), use: m('use'), bull: p.demandSd ? m('bullwhip') : null }; }, usual = many({ ...first, stopDays: 0, surge: 0 });
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!s || !W) return; const a = s.one.series, top = Math.max(...a.map(x => x.stock), 1), low = Math.max(...a.map(x => x.backlog), top * .15), mid = 14 + (H - 48) * top / (top + low), X = i => i / (a.length - 1) * W, Y = v => mid - v / (top + low) * (H - 48), st = a.map((x, i) => x.stopped ? i : -1).filter(i => i >= 0), area = (k, g) => path([[0, mid], ...a.map((x, i) => [X(i), Y(g * x[k])]), [W, mid]]) + 'Z';
    svg.innerHTML = (st.length ? `<rect x="${X(st[0])}" y="8" width="${X(st.at(-1)) - X(st[0]) + 2}" height="${H - 36}" fill="#2c3b52"/>${text(X(st[0]) + 4, 20, 'Supplier stopped', 'start', '#cbd5e3')}` : '') + `<path d="${area('stock', 1)}" fill="#67d4ee"/><path d="${area('backlog', -1)}" fill="#ff7d63"/><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="#fff"/><line x1="${X(day - 1)}" x2="${X(day - 1)}" y1="8" y2="${H - 28}" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/>` + text(0, H - 8, 'Day 1', 'start', '#cbd5e3') + text(W, H - 8, `Day ${a.length}`, 'end', '#cbd5e3');
  };
  const flow = () => {
    const d = s.one.series[day - 1], box = (x, t, v, c) => `<rect x="${x}" y="30" width="126" height="78" rx="10" fill="${c}"/>` + text(x + 63, 58, t, 'middle', '#101b2b', 'font-weight="700"') + text(x + 63, 84, v, 'middle', '#101b2b');
    const run = timer && !d.stopped, arrow = (x, on) => `<line x1="${x}" x2="${x + 36}" y1="69" y2="69" stroke="${on ? '#2458e6' : '#b7c0cc'}" stroke-width="5" stroke-dasharray="8 6" ${on && run && !calm ? `stroke-dashoffset="${-day * 7 % 14}"` : ''}/><path d="M${x + 34} 60l12 9-12 9z" fill="${on ? '#2458e6' : '#b7c0cc'}"/>`;
    $('flow').innerHTML = box(4, 'Supplier', d.stopped ? 'stopped' : 'delivering', d.stopped ? '#ffc4ba' : '#d5e1fc') + arrow(134, !d.stopped) + box(184, 'Plant', `${short(d.raw)} material`, d.raw < 1 ? '#ffc4ba' : '#d5e1fc') + arrow(314, d.raw >= 1) + box(364, 'Warehouse', `${short(d.stock)} in stock`, d.stock < 1 ? '#ffc4ba' : '#d5e1fc') + arrow(494, d.stock >= 1) + box(544, 'Customers', d.backlog >= 1 ? `${short(d.backlog)} waiting` : 'served', d.backlog >= 1 ? '#ffc4ba' : '#d5e1fc'); $('day-out').textContent = day; $('day').value = day; chart();
  };
  const run = () => {
    const v = Object.fromEntries(ids.map(i => [i, Number($(i).value)])); ids.forEach(i => { $(i + '-out').textContent = v[i] + unit[i]; }); const p = read(v), m = many(p); s = { one: Calc.supplyChain({ ...p, seed: 1 }), m };
    $('service').textContent = pct(m.service); $('delay').textContent = m.delay.toFixed(1); $('cost').textContent = short(m.cost); $('use').textContent = pct(m.use, 0);
    const c = m.cost / usual.cost - 1; $('say').textContent = m.service >= usual.service - .005 ? `Service holds up. ${Math.abs(c) < .01 ? 'Daily cost is about the same as normal.' : `Daily cost is ${pct(Math.abs(c), 0)} ${c >= 0 ? 'higher' : 'lower'} than normal.`}` : `${pct(usual.service - m.service)} fewer units arrive on time than normal, and daily cost is ${pct(Math.abs(c), 0)} ${c >= 0 ? 'higher' : 'lower'}.`;
    $('table').innerHTML = [['Delivered on time', pct(usual.service), pct(m.service)], ['Average delay, days', usual.delay.toFixed(2), m.delay.toFixed(2)], ['Cost a day', short(usual.cost), short(m.cost)], ['Capacity used', pct(usual.use, 0), pct(m.use, 0)], ['Order swings against demand swings', usual.bull.toFixed(1) + ' times', m.bull === null ? 'no variation' : m.bull.toFixed(1) + ' times']].map(r => `<tr><td>${r[0]}</td><td class="n">${r[1]}</td><td class="n"><b>${r[2]}</b></td></tr>`).join(''); flow();
  };
  const stop = () => { clearInterval(timer); timer = 0; $('play').textContent = 'Play'; flow(); };
  $('play').addEventListener('click', () => { if (timer) return stop(); if (day >= 180) day = 1; $('play').textContent = 'Pause'; timer = setInterval(() => { if (day >= 180) return stop(); day++; flow(); }, 120); });
  $('day').addEventListener('input', () => { day = Number($('day').value); if (timer) stop(); else flow(); }); remember('supply', ids, run); $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = JSON.parse(b.dataset.v); ids.forEach(i => { $(i).value = v[i] ?? $(i).defaultValue; }); run(); }); run(); watch('chart', chart);
}

// ---------- Queues ----------
if ($('tool-queue')) {
  let v = null, seed = 1;
  const chart = () => { const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!v || !W) { svg.innerHTML = ''; return; } const w = v.sim.map(x => x.wait * 60), top = Math.max(...w, 1), k = W / w.length; svg.innerHTML = w.map((x, i) => `<rect x="${i * k}" y="${H - 26 - x / top * (H - 46)}" width="${Math.max(1, k - .8)}" height="${Math.max(1.5, x / top * (H - 46))}" fill="${x > v.limit ? '#ff7d63' : '#67d4ee'}"/>`).join('') + text(0, 14, `${fmt(top)} min`, 'start', '#cbd5e3') + text(0, H - 8, 'First customer', 'start', '#cbd5e3') + text(W, H - 8, '200th', 'end', '#cbd5e3'); };
  const run = () => {
    const a = val('arrive'), m = val('serve'), c = val('staff'), pay = val('pay'), wait = val('waitcost'), limit = val('limit'), bad = !(a > 0 && a <= 1000) ? 'Arrivals must be above 0 and no more than 1,000 an hour.' : !(m > 0) ? 'Service time must be above 0.' : !(Number.isInteger(c) && c >= 1 && c <= 60) ? 'Staff must be a whole number from 1 to 60.' : !(pay >= 0 && wait >= 0 && limit >= 0) ? 'Costs and the time limit must be 0 or more.' : a * m / 60 > 55 ? 'This needs more than 55 staff. Please use a smaller example.' : '';
    fail(bad); if (bad) { v = null; ['w', 'l', 'u', 'pw'].forEach(i => { $(i).textContent = '–'; }); $('say').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    const s = 60 / m, q = Calc.queue(a, s, c), least = Math.floor(a / s) + 1, opts = Array.from({ length: 5 }, (_, i) => least + i).map(k => { const x = Calc.queue(a, s, k); return { k, ...x, cost: k * pay + x.line * wait }; }), best = opts.reduce((p, x) => x.cost < p.cost ? x : p); v = { sim: Calc.queueSim(a, s, c, 200, seed), limit };
    $('w').textContent = q.stable ? fmt(q.wait * 60) : '∞'; $('l').textContent = q.stable ? fmt(q.line) : '∞'; $('u').textContent = pct(q.use, 0); $('pw').textContent = q.stable ? pct(q.waitChance, 0) : '100%';
    $('say').textContent = !q.stable ? `${c} staff can’t keep up. The line grows all day, and you need at least ${least}.` : c === best.k ? `${c} staff gives the lowest total cost of the options below.` : `${best.k} staff would cost less in total: ${fmt(best.cost)} an hour against ${fmt(c * pay + q.line * wait)}.`;
    $('table').innerHTML = opts.map(o => `<tr><td class="n">${o.k === best.k ? `<b>${o.k}</b>` : o.k}</td><td class="n">${pct(o.use, 0)}</td><td class="n">${fmt(o.wait * 60)}</td><td class="n">${fmt(o.line)}</td><td class="n">${o.k === best.k ? `<b>${fmt(o.cost)}</b>` : fmt(o.cost)}</td></tr>`).join(''); chart();
  };
  remember('queue', ['arrive', 'serve', 'staff', 'pay', 'waitcost', 'limit'], run); $('again').addEventListener('click', () => { seed++; run(); }); watch('chart', chart); run();
}

// ---------- Transport cost ----------
if ($('tool-transport')) {
  let out = null;
  const run = () => {
    const t = Calc.parseCSV($('data').value), h = t[0] || [], n = h.length - 2, m = t.length - 2, num = c => c.map(x => x === '' ? NaN : Number(x)), cost = t.slice(1, -1).map(r => num(r.slice(1, -1))), supply = num(t.slice(1, -1).map(r => r.at(-1))), demand = num((t.at(-1) || []).slice(1, n + 1));
    const bad = n < 1 || m < 1 ? 'Use one column per destination, a supply column, one row per source and a demand row at the end.' : n > 12 || m > 12 ? 'Please use 12 sources and 12 destinations or fewer.' : t.slice(1, -1).some(r => r.length !== h.length) || ![...cost.flat(), ...supply, ...demand].every(x => x >= 0) || demand.length !== n ? 'Every cost, supply and demand must be a number of 0 or more.' : '';
    fail(bad); if (bad) { out = null; $('verdict').textContent = $('say').textContent = ''; $('thead').innerHTML = $('table').innerHTML = $('bars').innerHTML = ''; return; }
    const r = Calc.transport(cost, supply, demand), need = Calc.sum(demand), have = Calc.sum(supply), s = [...supply], d = [...demand]; let greedy = 0; cost.flatMap((row, i) => row.map((c, j) => [c, i, j])).sort((a, b) => a[0] - b[0]).forEach(([c, i, j]) => { const q = Math.min(s[i], d[j]); s[i] -= q; d[j] -= q; greedy += q * c; }); out = { h, t, r };
    $('verdict').textContent = `Lowest total cost: ${money(r.total)}.`; $('say').textContent = need > have ? `Supply is ${fmt(need - have)} short of demand. The plan delivers as much as possible at the lowest cost.` : greedy > r.total + 1e-6 ? `Always filling the cheapest route first would cost ${money(greedy)}, which is ${pct(greedy / r.total - 1)} more.` : 'Here, filling the cheapest route first gives the same cost. It often does not.';
    $('bars').innerHTML = [['Best plan', r.total, ''], ['Cheapest route first', greedy, 'hot']].map(([a, x, c]) => `<div class="${c}"><span><b>${a}</b><b>${money(x)}</b></span><i style="width:${x / Math.max(greedy, r.total, 1) * 100}%"></i></div>`).join('');
    $('thead').innerHTML = '<tr><th>From</th>' + h.slice(1, -1).map(x => `<th class="n">${esc(x)}</th>`).join('') + '<th class="n">Unused</th></tr>'; $('table').innerHTML = r.plan.map((p, i) => `<tr><td>${esc(t[i + 1][0])}</td>${p.map(x => `<td class="n">${x > 1e-9 ? `<b>${fmt(x)}</b>` : '–'}</td>`).join('')}<td class="n">${fmt(supply[i] - Calc.sum(p))}</td></tr>`).join('');
  };
  const save = remember('transport', ['data'], run); tableTools($('data'), $('error'), () => out ? [['From', ...out.h.slice(1, -1)], ...out.r.plan.map((p, i) => [out.t[i + 1][0], ...p])] : [], 'transport-plan.csv', () => { save(); run(); }); run();
}

// ---------- Data explorer ----------
if ($('tool-explore')) {
  let cols = [], fit = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!fit || !W) { svg.innerHTML = ''; return; } const { x, y, a, b } = fit, lx = Math.min(...x), hx = Math.max(...x), ly = Math.min(...y), hy = Math.max(...y), X = v => 52 + (v - lx) / (hx - lx || 1) * (W - 72), Y = v => H - 36 - (v - ly) / (hy - ly || 1) * (H - 56), cy = v => Math.max(6, Math.min(H - 32, Y(v)));
    svg.innerHTML = `<path d="M46 8V${H - 30}H${W - 6}" fill="none" stroke="#8b99ad"/>` + (hx > lx ? `<line x1="${X(lx)}" x2="${X(hx)}" y1="${cy(a + b * lx)}" y2="${cy(a + b * hx)}" stroke="#e2553f" stroke-width="3"/>` : '') + x.map((v, i) => `<circle cx="${X(v)}" cy="${Y(y[i])}" r="5" fill="#2458e6" fill-opacity=".7"/>`).join('') + text(42, Y(hy) + 5, short(hy), 'end') + text(42, Y(ly) + 5, short(ly), 'end') + text(X(lx), H - 12, short(lx), 'middle') + text(X(hx), H - 12, short(hx), 'end') + text((W + 46) / 2, H - 12, esc(fit.nx), 'middle', '#101b2b', 'font-weight="700"');
  };
  const pairs = (p, q) => p.v.map((x, i) => [x, q.v[i]]).filter(([a, b]) => a !== null && b !== null);
  const run = () => {
    const t = Calc.parseCSV($('data').value), h = t[0] || [], body = t.slice(1), bad = body.length < 5 ? 'Add a heading row and at least 5 rows of data.' : body.length > 5000 ? 'Please use 5,000 rows or fewer.' : '';
    cols = bad ? [] : h.flatMap((name, j) => { const raw = body.map(r => r[j] ?? ''), v = raw.map(x => x === '' || !Number.isFinite(Number(x)) ? null : Number(x)), ok = v.filter(x => x !== null); return ok.length >= raw.filter(x => x !== '').length * .8 && ok.length >= 5 ? [{ name: name || `Column ${j + 1}`, v, ok }] : []; }).slice(0, 10);
    const no = bad || (cols.length < 2 ? 'At least two columns must hold numbers.' : ''); fail(no); if (no) { fit = null; ['stats', 'chead', 'corr'].forEach(i => { $(i).innerHTML = ''; }); $('verdict').textContent = $('say').textContent = ''; chart(); return; }
    ['cx', 'cy'].forEach((id, k) => { const old = $(id).value || (k ? $(id).dataset.want : $(id).dataset.want); $(id).innerHTML = cols.map(c => `<option>${esc(c.name)}</option>`).join(''); $(id).value = cols.some(c => c.name === old) ? old : cols[k ? cols.length - 1 : 0].name; });
    $('stats').innerHTML = cols.map(c => { const s = [...c.ok].sort((a, b) => a - b); return `<tr><td>${esc(c.name)}</td>${[c.ok.length, c.v.length - c.ok.length, Calc.mean(s), Calc.quantile(s, .5), Calc.sd(s), s[0], s.at(-1)].map(x => `<td class="n">${fmt(Math.round(x * 100) / 100)}</td>`).join('')}</tr>`; }).join('');
    const C = cols.map(p => cols.map(q => { const z = pairs(p, q); return z.length > 2 ? Calc.correlation(z.map(a => a[0]), z.map(a => a[1])) : 0; })); $('chead').innerHTML = '<tr><th></th>'.replace('<th></th>', '<th>Correlation</th>') + cols.map(c => `<th class="n">${esc(c.name)}</th>`).join('') + '</tr>'; $('corr').innerHTML = C.map((r, i) => `<tr><td>${esc(cols[i].name)}</td>${r.map((x, j) => `<td class="n" style="background:${i === j ? '#eef0f3' : x > 0 ? `rgba(36,88,230,${Math.abs(x) * .3})` : `rgba(255,125,99,${Math.abs(x) * .45})`}">${x.toFixed(2)}</td>`).join('')}</tr>`).join('');
    const p = cols.find(c => c.name === $('cx').value), q = cols.find(c => c.name === $('cy').value), z = pairs(p, q), x = z.map(a => a[0]), y = z.map(a => a[1]), f = Calc.ols(x, y); fit = { x, y, ...f, nx: p.name };
    $('verdict').textContent = p === q ? 'Choose two different columns.' : new Set(x).size < 2 ? `${p.name} never changes, so there is nothing to compare.` : f.se !== null && Math.abs(f.b) < 2 * f.se ? `No clear straight-line link between ${p.name} and ${q.name}.` : `When ${p.name} is higher by 1, ${q.name} is ${f.b > 0 ? 'higher' : 'lower'} by about ${Math.abs(f.b).toPrecision(3)}.`;
    $('say').textContent = p === q ? '' : `${q.name} = ${f.a.toPrecision(4)} ${f.b < 0 ? '−' : '+'} ${Math.abs(f.b).toPrecision(3)} × ${p.name}. The line explains ${pct(f.r2, 0)} of the variation, over ${x.length} rows${f.se !== null ? `. Rough range for the slope: ${(f.b - 2 * f.se).toPrecision(3)} to ${(f.b + 2 * f.se).toPrecision(3)}` : ''}.`; chart();
  };
  const save = remember('explore', ['data', 'cx', 'cy'], run); tableTools($('data'), $('error'), () => [['Column', 'Count', 'Missing', 'Mean', 'Median', 'SD', 'Min', 'Max'], ...cols.map(c => { const s = [...c.ok].sort((a, b) => a - b); return [c.name, c.ok.length, c.v.length - c.ok.length, ...[Calc.mean(s), Calc.quantile(s, .5), Calc.sd(s), s[0], s.at(-1)].map(x => +x.toFixed(4))]; })], 'summary.csv', () => { save(); run(); }); watch('chart', chart); run();
}

// ---------- Machine learning playground ----------
if ($('tool-model')) {
  const F = [['months', 'Months as a customer'], ['orders', 'Orders in the last 6 months'], ['days', 'Days since the last order'], ['issues', 'Complaints this year']], r = Calc.rng(21), clamp = (x, a, b) => Math.min(b, Math.max(a, Math.round(x)));
  // Made-up customers. The rule that decides who leaves is hidden from the model, which has to learn it.
  const people = Array.from({ length: 900 }, () => { const x = [clamp(24 + 16 * Calc.normal(r), 1, 72), clamp(6 + 3.5 * Calc.normal(r), 0, 18), clamp(38 + 26 * Calc.normal(r), 0, 120), clamp(-Math.log(1 - r()) * 1.1, 0, 6)], z = -1.5 - .035 * (x[0] - 24) - .22 * (x[1] - 6) + .03 * (x[2] - 38) + .5 * (x[3] - 1); return { x, y: +(r() < 1 / (1 + Math.exp(-z))) }; });
  const train = people.slice(0, 600), check = people.slice(600), model = Calc.logistic(train.map(p => p.x), train.map(p => p.y)), score = check.map(p => model.predict(p.x)), truth = check.map(p => p.y), area = Calc.auc(score, truth);
  $('fit').innerHTML = [['Trained on', '600 customers'], ['Checked on', '300 it had not seen'], ['Left, in the check group', pct(Calc.mean(truth), 0)], ['Ranking quality (AUC)', area.toFixed(2)]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const run = () => {
    const x = F.map(([i]) => Number($(i).value)); F.forEach(([i], k) => { $(i + '-out').textContent = x[k]; }); const p = model.predict(x), part = model.parts(x), max = Math.max(...part.map(Math.abs), 1), offer = val('offer'), worth = val('worth'), works = val('works'), bad = !(offer >= 0) || !(worth > 0) || !(works > 0 && works <= 100) ? 'Enter an offer cost of 0 or more, a value above 0 and a success rate from 1 to 100.' : ''; fail(bad);
    $('chance').textContent = pct(p, 0); $('why').innerHTML = part.map((v, k) => `<div class="${v > 0 ? 'hot' : ''}"><span><b>${F[k][1]}</b><b>${v > 0 ? 'raises' : 'lowers'} the risk</b></span><i style="width:${Math.abs(v) / max * 100}%"></i></div>`).join('');
    if (bad) { $('act').textContent = $('cut-say').textContent = ''; $('table').innerHTML = ''; return; }
    const cut = Math.min(1, offer / (worth * works / 100)), sets = [['Offer to nobody', 1.01], ['Offer when it should pay', cut], ['Offer to everybody', 0]]; $('act').textContent = p >= cut ? 'Suggested action: make the offer. A person should confirm it.' : 'Suggested action: no offer.'; $('cut-say').textContent = cut >= 1 ? 'The offer costs more than it can bring back, so it never pays.' : `An offer pays off when the chance of leaving is above ${pct(cut, 0)}: ${fmt(offer)} ÷ (${fmt(worth)} × ${works}%).`;
    $('table').innerHTML = sets.map(([n, c]) => { const m = Calc.confusion(score, truth, c), sent = m.hit + m.falseAlarm; return `<tr><td>${n}</td><td class="n">${sent}</td><td class="n">${m.hit}</td><td class="n">${m.miss}</td><td class="n"><b>${signed2(m.hit * works / 100 * worth - sent * offer)}</b></td></tr>`; }).join('');
  };
  const signed2 = v => (v > 0 ? '+' : '') + money(v); remember('model', [...F.map(f => f[0]), 'offer', 'worth', 'works'], run); run();
}
