// Interface code for the analytics tools. The formulas are in calc.js.
const money = n => Math.round(n).toLocaleString('en-US'), pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const val = i => { const t = $(i).value.trim(); return t === '' ? NaN : Number(t); };
// Remembers inputs in this browser only, and wires the page's Reset button.
function remember(key, ids, run) {
  const first = Object.fromEntries(ids.map(i => [i, $(i).value]));
  try { const s = JSON.parse(localStorage.getItem(key) || '{}'); ids.forEach(i => { if (s[i] != null) $(i).value = s[i]; }); } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map(i => [i, $(i).value])))); } catch {} };
  ids.forEach(i => $(i).addEventListener('input', () => { save(); run(); }));
  $('reset').addEventListener('click', () => { ids.forEach(i => { $(i).value = first[i]; }); try { localStorage.removeItem(key); } catch {} run(); });
  document.querySelectorAll('form').forEach(f => f.addEventListener('submit', e => e.preventDefault()));
  return save;
}
async function copy(text, status) { try { await navigator.clipboard.writeText(text); status.textContent = 'Copied.'; } catch { status.textContent = 'Copying was blocked. Please select the text and copy it.'; } }
// File upload into a text box, plus Copy and Download buttons for the result table.
function saveFile(name, body, type, status = $('done')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); status.textContent = 'Download started. If nothing appears, use Copy instead.'; }
function tableTools(box, status, rows, name, changed) {
  $('upload').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const xl = /\.xlsx$/i.test(f.name);
    if (f.size > (xl ? 5e6 : 1e6)) { status.hidden = false; status.textContent = 'That file is too large. Please use a CSV under 1 MB or an Excel file under 5 MB.'; } else if (/\.xls$/i.test(f.name)) { status.hidden = false; status.textContent = 'Old .xls files cannot be read. Save it as .xlsx or CSV and try again.'; }
    else { try { box.value = xl ? Calc.toCSV((await readXlsx(await f.arrayBuffer())).map(r => r.map(c => c !== '' && Number.isFinite(Number(c)) ? Number(c) : c))) : await f.text(); changed(); } catch { status.hidden = false; status.textContent = 'This Excel file could not be read. Try saving the sheet as CSV.'; } }
    e.target.value = '';
  });
  $('copy').addEventListener('click', () => copy(rows().map(r => r.join('\t')).join('\n'), $('done')));
  $('download').addEventListener('click', () => {
    saveFile(name, '\ufeff' + Calc.toCSV(rows()), 'text/csv');
  });
}
const advice = a => { if ($('advice')) $('advice').innerHTML = a.map(x => `<li>${esc(x)}</li>`).join(''); };
const fail = msg => { $('error').textContent = msg; $('error').hidden = !msg; };
const watch = (id, draw) => { const o = new ResizeObserver(draw); o.observe($(id)); };

// ---------- Replenishment simulator ----------
if ($('tool-sim')) {
  let s = null, seed = 1;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!s || !W) { svg.innerHTML = ''; return; }
    const a = s.run.series, top = Math.max(...a, s.point) * 1.05 || 1, X = i => 8 + i / (a.length - 1) * (W - 16), Y = v => H - 28 - v / top * (H - 40);
    svg.innerHTML = a.map((v, i) => v === 0 ? `<rect x="${X(i) - 1}" y="12" width="${Math.max(2, (W - 16) / a.length)}" height="${H - 40}" fill="#ff7d63" opacity=".55"/>` : '').join('') + `<path d="M${a.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')}" fill="none" stroke="#67d4ee" stroke-width="2"/><line x1="8" x2="${W - 8}" y1="${Y(s.point)}" y2="${Y(s.point)}" stroke="#fff" stroke-dasharray="6 5"/><text x="8" y="${H - 7}" font-size="14" fill="#cbd5e3">Day 1</text><text x="${W - 8}" y="${H - 7}" text-anchor="end" font-size="14" fill="#cbd5e3">Day ${a.length}</text>`;
  };
  const run = () => {
    const v = { demand: val('demand'), demandSd: val('demandSd'), lead: val('lead'), leadSd: val('leadSd'), point: val('point'), quantity: val('quantity'), days: 365 }, k = { s: val('orderCost'), h: val('holding'), p: val('shortage') };
    const bad = !(v.demand > 0 && v.demand <= 1e6) ? 'Average daily demand must be above 0 and no more than 1,000,000.' : !(v.demandSd >= 0) || !(v.leadSd >= 0) ? 'Variations must be 0 or more.' : !(v.lead >= 0 && v.lead <= 365) ? 'Lead time must be between 0 and 365 days.' : !(v.point >= 0) ? 'Reorder point must be 0 or more.' : !(k.s >= 0 && k.h >= 0 && k.p >= 0) ? 'Costs must be 0 or more.' : !(v.quantity >= v.demand / 5) ? 'Order quantity must cover at least a fifth of one day’s demand.' : '';
    fail(bad); if (bad) { s = null; ['fill', 'outs', 'avg', 'count'].forEach(i => { $(i).textContent = '–'; }); $('say').textContent = ''; $('compare').innerHTML = $('costs').innerHTML = $('risk').textContent = ''; chart(); return; }
    const many = p => { const r = Array.from({ length: 200 }, (_, i) => Calc.simulate({ ...v, point: p, seed: i + 1 })), m = k => Calc.mean(r.map(x => x[k])); return { p, any: Calc.mean(r.map(x => +(x.stockoutDays > 0))), f: m('fill'), out: m('stockoutDays'), avg: m('average'), orders: m('orders'), parts: [m('orders') * k.s, m('average') * k.h, m('lost') * k.p] }; };
    s = { run: Calc.simulate({ ...v, seed }), point: v.point };
    const base = many(v.point), step = Math.max(1, Math.round(v.demand * Math.max(1, v.lead) * .15)), rows = [many(Math.max(0, v.point - step)), base, many(v.point + step)];
    $('fill').textContent = pct(base.f); $('outs').textContent = fmt(base.out); $('avg').textContent = money(base.avg); $('count').textContent = fmt(base.orders);
    $('say').textContent = `Across 200 simulated years, this policy meets ${pct(base.f)} of demand and runs short on about ${fmt(base.out)} days a year.`;
    $('compare').innerHTML = rows.map((r, i) => `<tr><td>${i === 1 ? '<b>Your policy</b>' : i ? 'Reorder earlier' : 'Reorder later'}</td><td class="n">${fmt(r.p)}</td><td class="n">${pct(r.f)}</td><td class="n">${fmt(r.out)}</td><td class="n">${money(r.avg)}</td><td class="n">${money(Calc.sum(r.parts))}</td></tr>`).join('');
    const total = Calc.sum(base.parts), top = Math.max(...base.parts, 1); $('costs').innerHTML = ['Placing orders', 'Holding stock', 'Lost sales'].map((n, i) => `<div class="${i === 2 ? 'hot' : ''}"><span><b>${n}</b><b>${money(base.parts[i])}</b></span><i style="width:${base.parts[i] / top * 100}%"></i></div>`).join('');
    const best = k.h > 0 && k.p > 0 && k.s > 0 && v.lead > 0 ? Calc.bestPolicy({ ...v, orderCost: k.s, holding: k.h, shortage: k.p }) : null; $('risk').textContent = `Total: ${money(total)} a year. ${pct(base.any, 0)} of simulated years had at least one stock-out.` + (best && Number.isFinite(best.quantity) ? ` As a guide, theory suggests ordering about ${money(best.quantity)} units at a reorder point near ${money(best.point)}.` : '');
    chart();
  };
  remember('simulator', ['demand', 'demandSd', 'lead', 'leadSd', 'point', 'quantity', 'orderCost', 'holding', 'shortage'], run);
  $('again').addEventListener('click', () => { seed++; run(); }); watch('chart', chart); run();
}

// ---------- Forecasting studio ----------
if ($('tool-forecast')) {
  let view = null, table = [];
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!view || !W) { svg.innerHTML = $('errors').innerHTML = ''; return; }
    const { y, test, next, h, band } = view, n = y.length + next.length, max = Math.max(...y, ...test, ...next.map(v => v + band)) || 1, top = max * 1.06, L = 46, X = i => L + i / (n - 1) * (W - L - 8), Y = v => H - 26 - v / top * (H - 40), line = (a, s) => 'M' + a.map((v, i) => `${X(i + s).toFixed(1)} ${Y(v).toFixed(1)}`).join('L'), st = y.length - h;
    svg.innerHTML = `<rect x="${X(st - .5)}" y="10" width="${X(y.length - .5) - X(st - .5)}" height="${H - 36}" fill="#eef0f3"/>` + [0, .5, 1].map(f => `<line x1="${L}" x2="${W - 8}" y1="${Y(max * f)}" y2="${Y(max * f)}" stroke="#d8dde5"/><text x="${L - 6}" y="${Y(max * f) + 5}" text-anchor="end" font-size="13" fill="#4c5a6e">${fmt(Math.round(max * f))}</text>`).join('') + `<path d="${line(next.map(v => v + band), y.length)}L${next.map((v, i) => `${X(y.length + i).toFixed(1)} ${Y(Math.max(0, v - band)).toFixed(1)}`).reverse().join('L')}Z" fill="#d5e1fc"/><path d="${line(y, 0)}" fill="none" stroke="#101b2b" stroke-width="2.5"/><path d="${line(test, st)}" fill="none" stroke="#e2553f" stroke-width="3"/><path d="${line(next, y.length)}" fill="none" stroke="#2458e6" stroke-width="3" stroke-dasharray="6 4"/><text x="${L}" y="${H - 6}" font-size="13" fill="#4c5a6e">Month 1</text><text x="${W - 8}" y="${H - 6}" text-anchor="end" font-size="13" fill="#4c5a6e">Month ${n}</text>`;
    const e = test.map((p, i) => p - y[st + i]), big = Math.max(...e.map(Math.abs)) || 1, s2 = $('errors'), w = s2.clientWidth, k = w / h;
    s2.innerHTML = `<line x1="0" x2="${w}" y1="60" y2="60" stroke="#8b99ad"/>` + e.map((x, i) => { const q = Math.abs(x) / big * 36; return `<rect x="${i * k + k * .2}" y="${x > 0 ? 60 - q : 60}" width="${k * .6}" height="${Math.max(1, q)}" fill="${x > 0 ? '#ff7d63' : '#2458e6'}"/><text x="${i * k + k / 2}" y="${x > 0 ? 54 - q : 76 + q}" text-anchor="middle" font-size="13" fill="#101b2b">${x > 0 ? '+' : ''}${Math.round(x)}</text>`; }).join('');
  };
  const run = () => {
    const y = $('data').value.split(/[\s,;]+/).filter(Boolean).map(Number), h = Number($('hold').value), rank = $('rank').value, folds = Number($('folds').value);
    const bad = y.some(v => !(v >= 0)) ? 'Use numbers of 0 or more, without thousands separators or headings.' : y.length > 240 ? 'Please use 240 months or fewer.' : y.length < h + 6 ? `Add more history: at least ${h + 6} months for this test.` : Calc.sum(y.slice(-h)) === 0 ? 'The hidden months are all zero, so a percentage error cannot be calculated.' : '';
    fail(bad); if (bad) { view = null; table = []; $('verdict').textContent = $('next').textContent = $('how').textContent = ''; $('table').innerHTML = ''; chart(); return; }
    const t = Calc.backtest(y, h, folds), res = t.rows.filter(r => !r.skipped).sort((a, b) => a[rank] - b[rank]), best = res[0], next = Calc.forecast[best.name](y, 6), band = 1.2816 * best.rmse, base = res.find(r => r.name === 'Last value'); view = { y, test: best.last, next, h, band }; table = res;
    $('verdict').textContent = `“${best.name}” came closest, with a WAPE of ${pct(best.wape)}.`; $('how').textContent = `Tested from ${t.starts.length} starting point${t.starts.length > 1 ? 's' : ''}, ${h} months each time. Every forecast used only the months before it.` + (best !== base ? ` Its average miss is ${pct(1 - best.mae / base.mae, 0)} smaller than repeating the last value.` : ' No other method beat simply repeating the last value.');
    $('table').innerHTML = res.map((r, i) => `<tr><td>${i ? r.name : `<b>${r.name}</b>`}</td><td class="n">${r.mae.toFixed(1)}</td><td class="n">${r.rmse.toFixed(1)}</td><td class="n">${pct(r.wape)}</td><td class="n">${r.bias > 0 ? '+' : ''}${pct(r.bias)}</td></tr>`).join('') + t.rows.filter(r => r.skipped).map(r => `<tr><td>${r.name}</td><td colspan="4">Needs a longer history before the first test</td></tr>`).join('');
    $('next').textContent = `Next six months: ${next.map(v => fmt(Math.round(v))).join(', ')}. Allow about ${fmt(Math.round(band))} either way for a rough 80% range.`; chart();
  };
  const save = remember('forecast', ['data', 'hold', 'folds', 'rank'], run);
  tableTools($('data'), $('error'), () => [['Method', 'MAE', 'RMSE', 'WAPE', 'Bias'], ...table.map(r => [r.name, r.mae, r.rmse, r.wape, r.bias].map(x => typeof x === 'number' ? +x.toFixed(4) : x))], 'forecast-comparison.csv', () => { save(); run(); });
  watch('chart', chart); run();
}

// ---------- Performance scorecard ----------
if ($('tool-score')) {
  let out = [], names = [];
  const run = () => {
    const t = Calc.parseCSV($('data').value), head = t[0] || [], n = (head.length - 1) / 2, bad = [];
    const weights = $('weights').value.split(/[\s,;]+/).filter(Boolean).map(Number);
    let msg = !(n >= 1 && Number.isInteger(n)) ? 'The first row needs a name column, then a target and an actual column for each measure.' : weights.length !== n || weights.some(w => !(w >= 0)) || !(Calc.sum(weights) > 0) ? `Enter ${n} weights of 0 or more, one for each measure.` : '';
    const rows = msg ? [] : t.slice(1).flatMap((c, i) => { const v = c.slice(1).map(x => x === '' ? NaN : Number(x)), pairs = Array.from({ length: n }, (_, k) => [v[2 * k], v[2 * k + 1]]); if (c.length !== head.length || !c[0] || pairs.some(([a, b]) => !(a > 0) || !(b >= 0))) { bad.push(i + 2); return []; } return [{ name: c[0], pairs }]; });
    if (!msg && bad.length) msg = `Skipped row ${bad.join(', ')}: targets must be above 0 and every cell filled, without thousands separators.`; else if (!msg && !rows.length) msg = 'Add at least one row of data.';
    fail(msg); names = Array.from({ length: Math.max(0, Math.floor(n)) }, (_, k) => (head[1 + 2 * k] || '').replace(/\s*target\s*/i, '') || `Measure ${k + 1}`); out = rows.length ? Calc.scorecard(names.map((name, i) => ({ name, weight: weights[i] })), rows) : [];
    $('thead').innerHTML = out.length ? `<tr><th>Name</th><th class="n">Score</th>${names.map(x => `<th class="n">${esc(x)}</th>`).join('')}<th>Look at first</th></tr>` : '';
    $('table').innerHTML = out.map(r => `<tr><td>${esc(r.name)}</td><td class="n"><b>${(r.score * 100).toFixed(1)}</b></td>${r.attain.map(a => `<td class="n ${a >= 1 ? 'up' : a < .85 ? 'down' : ''}">${pct(a, 0)}</td>`).join('')}<td>${r.attain[r.weakest] >= 1 ? 'All targets met' : esc(names[r.weakest])}</td></tr>`).join('');
    $('bars').innerHTML = out.map((r, i) => `<div class="${i === out.length - 1 && out.length > 1 ? 'hot' : ''}"><span><b>${esc(r.name)}</b><b>${(r.score * 100).toFixed(1)}</b></span><i style="width:${Math.min(100, r.score / 1.2 * 100)}%"></i></div>`).join('');
    const gap = names.map((x, k) => { const T = Calc.sum(rows.map(r => r.pairs[k][0])), A = Calc.sum(rows.map(r => r.pairs[k][1])); return [x, A - T, A / T]; });
    const w0 = out.at(-1), m0 = [...gap].sort((a, b) => a[2] - b[2])[0], near = out.length > 1 && out[0].score - w0.score < .05;
    advice(!out.length ? [] : [w0.attain[w0.weakest] >= 1 ? 'Every branch meets its targets. Check if the targets are still ambitious enough.' : `Start with ${w0.name}. Its weakest measure is ${names[w0.weakest]}, at ${pct(w0.attain[w0.weakest], 0)} of target.`, m0[2] < 1 ? `${m0[0]} is the weakest measure for the whole business (${pct(m0[2], 0)}). If most rows miss it, the cause is probably shared.` : 'All measures reach their target in total.', near ? 'The scores are close together. A ranking says little here.' : `Ask what ${out[0].name} does differently before you set new targets.`]);
    $('gaps').innerHTML = rows.length ? gap.map(([x, g, a]) => `<tr><td>${esc(x)}</td><td class="n ${g < 0 ? 'down' : 'up'}">${g > 0 ? '+' : ''}${fmt(g)}</td><td class="n">${pct(a)}</td></tr>`).join('') : '';
  };
  const save = remember('scorecard', ['data', 'weights'], run);
  tableTools($('data'), $('error'), () => [['Name', 'Score', ...names.map(x => x + ' attainment')], ...out.map(r => [r.name, +(r.score * 100).toFixed(1), ...r.attain.map(a => +a.toFixed(4))])], 'scorecard.csv', () => { save(); run(); }); run();
}

// ---------- Rate comparison ----------
if ($('tool-claims')) {
  let out = null;
  const chart = () => {
    const svg = $('chart'), W = svg.clientWidth; if (!out || !W) { svg.innerHTML = ''; return; }
    const n = out.rows.length, H = n * 46 + 40, max = Math.min(1, Math.max(...out.rows.map(r => r.high)) * 1.05), L = Math.min(150, W * .34), X = p => L + p / max * (W - L - 14); svg.style.height = H + 'px';
    svg.innerHTML = `<line x1="${X(out.overall)}" x2="${X(out.overall)}" y1="6" y2="${H - 26}" stroke="#101b2b" stroke-dasharray="5 4"/><text x="${Math.min(X(out.overall), W - 90)}" y="${H - 8}" font-size="14" fill="#101b2b">Overall ${pct(out.overall)}</text>` + out.rows.map((r, i) => { const y = 28 + i * 46, c = r.signal === 'higher' ? '#c94630' : r.signal === 'lower' ? '#2458e6' : '#74839a'; return `<text x="0" y="${y + 5}" font-size="15" font-weight="600" fill="#101b2b">${esc(r.name.length > 17 ? r.name.slice(0, 16) + '…' : r.name)}</text><line x1="${X(r.low)}" x2="${X(r.high)}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="5" stroke-linecap="round"/><circle cx="${X(r.rate)}" cy="${y}" r="8" fill="${c}" stroke="#fff" stroke-width="2"/>`; }).join('');
  };
  const label = { higher: 'Higher than the others', lower: 'Lower than the others', unclear: 'No clear difference', 'only group': 'Nothing to compare' };
  const run = () => {
    const bad = [], rows = Calc.parseCSV($('data').value).flatMap((c, i) => { const [u, k] = [c[1], c[2]].map(x => x ? Number(x) : NaN); if (i === 0 && Number.isNaN(u)) return []; if (!c[0] || !(u > 0) || !(k >= 0) || k > u || !Number.isInteger(u) || !Number.isInteger(k)) { bad.push(i + 1); return []; } return [{ name: c[0], units: u, claims: k }]; });
    fail(bad.length ? `Skipped row ${bad.join(', ')}: use whole numbers, with no more problem cases than units.` : rows.length ? '' : 'Add at least one row of data.');
    out = rows.length ? Calc.claimRates(rows, Number($('level').value)) : null; const hi = out ? out.rows.filter(r => r.signal === 'higher') : [], top = out && [...out.rows].sort((a, b) => b.rate - a.rate)[0];
    $('verdict').textContent = !out ? '' : hi.length ? `Investigate first: ${hi.map(r => r.name).join(', ')}.` : 'No group is clearly worse than the others on this data.';
    $('extra').textContent = top && top.signal === 'unclear' && out.rows.length > 1 ? `${top.name} has the highest rate, but with ${top.units} units the evidence is too thin to say it is worse.` : '';
    $('table').innerHTML = out ? out.rows.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${fmt(r.units)}</td><td class="n">${fmt(r.claims)}</td><td class="n">${pct(r.rate)}</td><td class="n">${pct(r.low)} to ${pct(r.high)}</td><td class="${r.signal === 'higher' ? 'down' : ''}">${label[r.signal]}</td></tr>`).join('') : ''; chart();
  };
  const save = remember('claims', ['data', 'level'], run);
  tableTools($('data'), $('error'), () => [['Group', 'Units', 'Problem cases', 'Rate', 'Low', 'High', 'Reading'], ...(out ? out.rows : []).map(r => [r.name, r.units, r.claims, +r.rate.toFixed(4), +r.low.toFixed(4), +r.high.toFixed(4), label[r.signal]])], 'rates.csv', () => { save(); run(); });
  watch('chart', chart); run();
}

// ---------- Pricing and break-even ----------
if ($('tool-price')) {
  const run = () => {
    const b = { price: val('price'), cost: val('cost'), fixed: val('fixed'), volume: val('volume') }, sc = ['1', '2'].map(k => ['dp', 'dc', 'dv'].map(x => val(x + k)));
    const bad = !(b.price > 0) ? 'Price must be above 0.' : !(b.cost >= 0) || !(b.fixed >= 0) ? 'Costs must be 0 or more.' : !(b.volume > 0) ? 'Volume must be above 0.' : sc.flat().some(x => !(x > -100)) ? 'Scenario changes must be above -100%.' : '';
    fail(bad); if (bad) { $('table').innerHTML = $('bars').innerHTML = ''; $('verdict').textContent = $('need').textContent = ''; advice([]); return; }
    const cols = [['Today', b], ...sc.map(([p, c, v], i) => [`Scenario ${i ? 'B' : 'A'}`, { price: b.price * (1 + p / 100), cost: b.cost * (1 + c / 100), fixed: b.fixed, volume: b.volume * (1 + v / 100) }])].map(([n, x]) => ({ n, ...x, ...Calc.pricing(x) }));
    const f = [['Price', r => fmt(r.price)], ['Unit cost', r => fmt(r.cost)], ['Volume', r => fmt(r.volume)], ['Revenue', r => money(r.revenue)], ['Contribution per unit', r => fmt(r.unit)], ['Contribution margin', r => pct(r.margin)], ['Markup on cost', r => Number.isFinite(r.markup) ? pct(r.markup) : 'n/a'], ['Break-even volume', r => Number.isFinite(r.breakEven) ? fmt(Math.ceil(r.breakEven - 1e-9)) : 'Never'], ['Margin of safety', r => Number.isFinite(r.safety) ? pct(r.safety) : 'None'], ['Profit', r => `<b>${money(r.profit)}</b>`]];
    $('table').innerHTML = f.map(([k, g]) => `<tr><td>${k}</td>${cols.map(r => `<td class="n">${g(r)}</td>`).join('')}</tr>`).join('');
    const best = cols.reduce((p, q) => q.profit > p.profit + 1e-9 ? q : p), max = Math.max(...cols.map(r => Math.abs(r.profit))) || 1;
    $('verdict').textContent = best.n === 'Today' ? 'Neither scenario beats today’s profit.' : `${best.n} gives the highest profit, ${money(best.profit - cols[0].profit)} more than today.`;
    $('bars').innerHTML = cols.map(r => `<div class="${r.profit < 0 ? 'hot' : ''}"><span><b>${r.n}</b><b>${money(r.profit)}</b></span><i style="width:${Math.abs(r.profit) / max * 100}%"></i></div>`).join('');
    const at = cols[0], up = k => Calc.pricing({ price: b.price * (k === 0 ? 1.01 : 1), cost: b.cost * (k === 1 ? .99 : 1), fixed: b.fixed * (k === 3 ? .99 : 1), volume: b.volume * (k === 2 ? 1.01 : 1) }).profit - at.profit, lever = ['a 1% higher price', 'a 1% lower unit cost', '1% more volume', '1% lower fixed costs'].map((n, k) => [n, up(k)]).sort((x, y) => y[1] - x[1]);
    advice([best.n === 'Today' ? 'Keep today’s price until you find a better idea. Both scenarios cost profit.' : `Test ${best.n} with a small group first. The volume change is your assumption, not a result.`, `Small steps compared: ${lever[0][0]} adds ${money(lever[0][1])}, and ${lever[1][0]} adds ${money(lever[1][1])}.`, cols.some(r => r.unit <= 0) ? 'At least one version sells below unit cost. Avoid it, unless it has a clear purpose and an end date.' : at.safety < .15 ? 'Today’s safety margin is thin. Lower fixed costs before you take a risk with price.' : 'Agree in advance on the volume at which you would stop the test.']);
    const need = Calc.volumeNeeded(b.price, b.cost, sc[0][0] / 100); $('need').textContent = sc[0][0] === 0 ? '' : b.price <= b.cost ? 'Today’s price does not cover the unit cost, so extra volume cannot help.' : need === Infinity ? 'At Scenario A’s price, each unit sells at or below cost, so no volume can make up for it.' : `Scenario A changes the price by ${sc[0][0]}%. With unit cost unchanged, volume ${need > 0 ? 'must rise by at least' : 'could fall by up to'} ${pct(Math.abs(need))} to keep the same total contribution.`;
  };
  $('download').addEventListener('click', () => { const t = [...document.querySelectorAll('#table tr')].map(r => [...r.children].map(c => c.textContent)).map(r => /%$/.test(r[1]) ? [r[0] + ', %', ...r.slice(1).map(x => x.replace('%', ''))] : r).map(r => r.map((x, i) => i && /^-?[\d,.]+$/.test(x) ? Number(x.replace(/,/g, '')) : x)); if (t.length) saveFile('profit-scenarios.csv', '\ufeff' + Calc.toCSV([['Measure', 'Today', 'Scenario A', 'Scenario B'], ...t]), 'text/csv'); });
  remember('pricing', ['price', 'cost', 'fixed', 'volume', 'dp1', 'dc1', 'dv1', 'dp2', 'dc2', 'dv2'], run); run();
}

// ---------- Stock control self-check ----------
if ($('quiz')) {
  const areas = { Data: 'Start by counting a small group of high-value items every week and correcting the records.', Demand: 'Record lost sales as well as sales, and compare each forecast with what happened.', Replenishment: 'Set a reorder point for your most important items, using measured lead times.', Review: 'Agree on two or three stock KPIs and a monthly meeting where someone acts on them.' };
  const qs = [['Data', 'Do your stock records match a physical count?'], ['Data', 'Do you record the actual delivery time of each order?'], ['Demand', 'Do you forecast demand for your main items?'], ['Demand', 'Do you compare forecasts with actual demand?'], ['Replenishment', 'Does each important item have a reorder point based on data?'], ['Replenishment', 'Is safety stock set by how uncertain an item is, not one rule for all?'], ['Review', 'Do you classify items by value or importance?'], ['Review', 'Do you review slow-moving stock at least every quarter?']];
  $('quiz').innerHTML = qs.map(([, q], i) => `<li><fieldset><legend>${q}</legend><div class="pick">${[['Yes', 2], ['Partly', 1], ['No', 0]].map(([t, v]) => `<label><input type="radio" name="q${i}" id="q${i}-${v}" value="${v}">${t}</label>`).join('')}</div></fieldset></li>`).join('');
  const run = () => {
    const a = qs.map((_, i) => document.querySelector(`[name=q${i}]:checked`)?.value), done = a.filter(x => x != null).length;
    const s = Object.keys(areas).map(k => { const v = qs.map((q, i) => q[0] === k ? a[i] : null).filter(x => x != null).map(Number); return [k, v.length ? Calc.sum(v) / (v.length * 2) * 100 : null]; });
    $('quiz-say').textContent = done < 8 ? `${done} of 8 answered.` : `You scored ${Calc.sum(a.map(Number))} out of 16.`;
    $('quiz-bars').innerHTML = s.map(([k, v]) => `<div><span><b>${k}</b><b>${v === null ? 'Not answered' : Math.round(v) + '%'}</b></span><div class="track"><i style="width:${v || 0}%"></i></div></div>`).join('');
    if (done < 8) { $('quiz-next').innerHTML = ''; return; }
    const low = Math.min(...s.map(x => x[1]));
    $('quiz-next').innerHTML = low === 100 ? '<h3>What next</h3><p>Your basics are in place. The next gain may come from testing different service levels.</p>' : '<h3>Improve this first</h3>' + s.filter(x => x[1] === low).map(x => `<p><b>${x[0]}:</b> ${areas[x[0]]}</p>`).join('');
  };
  $('quiz-form').addEventListener('change', run); $('quiz-form').addEventListener('reset', () => setTimeout(run)); run();
}

// ---------- Contact brief ----------
if ($('brief')) {
  let text = '';
  const run = () => {
    const v = i => $('b-' + i).value.trim();
    text = ['Hello Hibba,', `I am writing about: ${v('type')}`, v('goal') && `What I want to decide or find out: ${v('goal')}`, v('data') && `What I have: ${v('data')}`, v('time') && `When I need it: ${v('time')}`, v('name') && `Regards,\n${v('name')}`].filter(Boolean).join('\n\n');
    $('b-out').textContent = text; if (EMAIL) $('b-send').href = `mailto:${EMAIL}?subject=${encodeURIComponent('Website enquiry: ' + v('type'))}&body=${encodeURIComponent(text)}`;
  };
  $('b-send').hidden = !EMAIL;
  $('brief').addEventListener('submit', e => e.preventDefault()); $('brief').addEventListener('input', run);
  $('b-copy').addEventListener('click', () => copy(text, $('b-msg'))); run();
}
