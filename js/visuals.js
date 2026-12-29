// Interactive mathematics. The algorithms are in calc.js.
// ---------- Resolving-set demo ----------
if ($('graph')) {
  const names = 'ABCDEFGH';
  const at = { A:[90,190], B:[190,75], C:[330,75], D:[430,190], E:[330,305], F:[190,305], G:[460,45], H:[545,190] };
  const edges = ['AB','BC','CD','DE','EF','FA','CG','DH'];
  const dist = {};
  for (const s of names) {
    dist[s] = { [s]: 0 }; const queue = [s];
    while (queue.length) { const v = queue.shift(); for (const e of edges) if (e.includes(v)) { const w = e.replace(v, ''); if (!(w in dist[s])) { dist[s][w] = dist[s][v] + 1; queue.push(w); } } }
  }
  const classes = set => { const m = {}; for (const v of names) { const k = [...set].map(s => dist[s][v]).join(','); (m[k] ??= []).push(v); } return Object.values(m); };
  let smallest = null;
  for (let size = 1; size <= 8 && !smallest; size++) for (let b = 1; b < 256; b++) {
    const s = [...names].filter((_, i) => b >> i & 1);
    if (s.length === size && classes(s).length === 8) { smallest = s; break; }
  }
  const colours = ['#ffc4ba', '#bcd3fb', '#f6dc8c', '#d5cbf2'];
  let chosen = new Set(['A']);
  const svg = $('graph');
  svg.innerHTML = edges.map(e => `<line x1="${at[e[0]][0]}" y1="${at[e[0]][1]}" x2="${at[e[1]][0]}" y2="${at[e[1]][1]}" stroke="#8494a5" stroke-width="3"/>`).join('')
    + [...names].map(v => `<g role="button" tabindex="0" data-v="${v}" transform="translate(${at[v]})"><circle class="hit" r="34" fill="transparent"/><circle class="dot" r="25" stroke-width="3"/><text text-anchor="middle" y="7" font-size="20" font-weight="800">${v}</text><text class="code" text-anchor="middle" y="48" font-size="17" font-weight="600" fill="#101b2b"></text></g>`).join('');
  const show = () => {
    const list = [...names].filter(v => chosen.has(v)), groups = classes(list), shared = groups.filter(g => g.length > 1);
    svg.querySelectorAll('g').forEach(g => {
      const v = g.dataset.v, on = chosen.has(v), k = shared.findIndex(c => c.includes(v)), code = '(' + list.map(s => dist[s][v]).join(', ') + ')';
      const dot = g.querySelector('.dot'); dot.setAttribute('fill', on ? '#101b2b' : k < 0 ? '#fff' : colours[k % 4]); dot.setAttribute('stroke', '#101b2b');
      g.querySelector('text').setAttribute('fill', on ? '#fff' : '#101b2b'); g.querySelector('.code').textContent = list.length ? code : '';
      g.setAttribute('aria-pressed', String(on)); g.setAttribute('aria-label', `Vertex ${v}, ${on ? 'landmark' : 'not a landmark'}${list.length ? ', distances ' + code : ''}`);
    });
    $('verdict').textContent = !list.length ? 'Choose at least one landmark.' : shared.length ? `${groups.length} different codes for 8 vertices: some still look the same.` : list.length === smallest.length ? `Resolved with ${list.length} landmarks, the fewest possible here.` : `Resolved: every vertex has its own code. It can be done with ${smallest.length}.`;
    $('groups').innerHTML = shared.map((g, i) => `<li style="background:${list.length ? colours[i % 4] : '#fff'}">{${g.join(', ')}}</li>`).join('');
    $('groups-label').hidden = !shared.length;
  };
  const flip = e => { const g = e.target.closest('g[data-v]'); if (!g) return; const v = g.dataset.v; chosen.has(v) ? chosen.delete(v) : chosen.add(v); show(); };
  svg.addEventListener('click', flip);
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(e); } });
  $('solve').addEventListener('click', () => { chosen = new Set(smallest); show(); });
  $('clear').addEventListener('click', () => { chosen = new Set(['A']); show(); });
  show();
}


// ---------- Zero-divisor graph of Z_n ----------
if ($('zd')) {
  const colours = ['#ffc4ba', '#bcd3fb', '#f6dc8c', '#d8d2ec', '#cfe0b8', '#f0cfe0', '#e3d5c3', '#cfd8dc', '#ffd9a8', '#b9ded6'];
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`; let timer = 0;
  const run = () => {
    const n = Number($('zd-n').value), g = Calc.zeroDivisorGraph(n), keys = Object.keys(g.classes), m = g.v.length, r = m > 30 ? 13 : m > 18 ? 17 : 23, at = {}; let i = 0;
    keys.forEach((k, c) => g.classes[k].forEach(x => { const a = i++ / m * 2 * Math.PI - Math.PI / 2, R = m === 1 ? 0 : 215; at[x] = [260 + R * Math.cos(a), 260 + R * Math.sin(a), colours[c % 10]]; }));
    $('zd').innerHTML = g.e.map(([a, b]) => `<line x1="${at[a][0]}" y1="${at[a][1]}" x2="${at[b][0]}" y2="${at[b][1]}" stroke="#8b99ad" stroke-width="${m > 25 ? 1 : 2}"/>`).join('') + g.v.map(x => `<circle cx="${at[x][0]}" cy="${at[x][1]}" r="${r}" fill="${at[x][2]}" stroke="#101b2b" stroke-width="2"/><text x="${at[x][0]}" y="${at[x][1] + r * .32}" text-anchor="middle" font-size="${r * .9}" font-weight="700">${x}</text>`).join('') + (m ? '' : '<text x="260" y="265" text-anchor="middle" font-size="24" font-weight="700">No points to draw</text>');
    const p = Calc.graphProperties(g.v, g.e); $('zd-out').textContent = n;
    $('zd-say').textContent = m ? `${plural(m, 'point')}, ${plural(g.e.length, 'connection')}, ${plural(keys.length, 'class')}`.replace('classs', 'class').replace(/(\d+) class$/, (s, k) => k === '1' ? s : `${k} classes`) : `${n} is prime, so no two non-zero numbers multiply to zero.`;
    $('zd-props').innerHTML = m ? [['Diameter', p.diameter], ['Density', p.density === null ? 'n/a' : p.density.toFixed(2)], ['Most connections at one point', p.maxDegree]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('') : '';
    $('zd').setAttribute('aria-label', `Zero-divisor graph for n = ${n}: ${$('zd-say').textContent}`);
    $('zd-groups').innerHTML = keys.map((k, c) => `<li style="background:${colours[c % 10]}">{${g.classes[k].join(', ')}}</li>`).join('');
  };
  const stop = () => { clearInterval(timer); timer = 0; $('zd-play').textContent = 'Play'; };
  $('zd-n').addEventListener('input', () => { stop(); run(); });
  $('zd-play').addEventListener('click', () => { if (timer) return stop(); $('zd-play').textContent = 'Pause'; timer = setInterval(() => { const n = Number($('zd-n').value); if (n >= 60) return stop(); $('zd-n').value = n + 1; run(); }, 1100); });
  $('zd-reset').addEventListener('click', () => { stop(); $('zd-n').value = 12; run(); }); run();
}

// ---------- Rough sets: approximations and reducts ----------
if ($('rs-pick')) {
  const cols = ['Demand', 'Lead time', 'Cost', 'Essential'], attrs = [1, 2, 3, 4], D = 5;
  const data = [['Desk lamp', 'High', 'Short', 'Low', 'No', 'Yes'], ['Server rack', 'Low', 'Long', 'High', 'Yes', 'Yes'], ['Photo frame', 'Low', 'Long', 'Low', 'No', 'No'], ['Phone case', 'High', 'Long', 'Low', 'No', 'Yes'], ['Wall clock', 'Low', 'Short', 'High', 'No', 'No'], ['Laptop battery', 'High', 'Long', 'High', 'Yes', 'Yes'], ['Fuse box', 'Low', 'Short', 'Low', 'Yes', 'No'], ['Film camera', 'Low', 'Long', 'High', 'No', 'No']];
  const found = Calc.reducts(data, attrs, D), yes = data.flatMap((r, i) => r[D] === 'Yes' ? [i] : []); let next = 0;
  $('rs-pick').innerHTML = cols.map((c, i) => `<label><input type="checkbox" id="rs-${i}" checked>${c}</label>`).join('');
  const names = a => a.length ? a.map(i => data[i][0]).join(', ') : 'none';
  const run = () => {
    const s = attrs.filter(a => $('rs-' + (a - 1)).checked), bad = Calc.conflicts(data, s, D), A = Calc.approximate(data, s, yes), exact = found.some(r => r.join() === s.join());
    $('rs-say').textContent = bad.length ? `${bad.length} of 8 products are in conflict. These columns are not enough.` : exact ? `This is a reduct: ${s.length} columns explain every decision, and none can be removed.` : 'Every decision is explained, but at least one column can still go.';
    $('rs-head').innerHTML = '<tr><th>Product</th>' + s.map(i => `<th>${cols[i - 1]}</th>`).join('') + '<th>Keep in stock?</th></tr>';
    $('rs-body').innerHTML = data.map((r, i) => `<tr${bad.includes(i) ? ' style="background:#ffe3de"' : ''}><td>${r[0]}</td>${s.map(c => `<td>${r[c]}</td>`).join('')}<td><b>${r[D]}</b></td></tr>`).join('');
    $('rs-sets').innerHTML = [['Certainly “Yes”', A.lower, 'lower approximation'], ['Cannot be decided', A.boundary, 'boundary'], ['Possibly “Yes”', A.upper, 'upper approximation']].map(([a, b, c]) => `<div><h3>${a}</h3><p>${names(b)}</p><p class="small">${b.length} of 8, ${c}</p></div>`).join('');
    $('rs-acc').textContent = `Accuracy of the approximation: ${A.lower.length} ÷ ${A.upper.length} = ${A.accuracy.toFixed(2)}. A value of 1 means the chosen columns describe the “Yes” group exactly.`;
  };
  const set = s => { attrs.forEach(a => { $('rs-' + (a - 1)).checked = s.includes(a); }); run(); };
  $('rs-pick').addEventListener('change', run); $('rs-all').addEventListener('click', () => set(attrs)); $('rs-solve').addEventListener('click', () => set(found[next++ % found.length])); run();
}

// ---------- Learning from neighbours ----------
if ($('at')) {
  const names = ['Store 1', 'Store 2', 'Store 3', 'Store 4', 'Store 5'], pos = [[260, 150], [95, 60], [430, 65], [90, 240], [425, 245]], start = 24;
  // Made-up monthly sales. Stores 2 and 4 share the seasonal shape of Store 1; Store 3 is opposite; Store 5 is flat.
  const shape = [0, 0, 6, 1, null], r = Calc.rng(5), sales = shape.map((s, k) => Array.from({ length: start }, (_, t) => 100 + (s === null ? 0 : 30 * Math.sin((t + s) / 12 * 2 * Math.PI)) + (k === 1 ? 6 : 14) * Calc.normal(r)));
  const score = [1, 2, 3, 4].map(k => Calc.correlation(sales[0], sales[k]));
  const run = () => {
    const T = Number($('at-t').value), w = Calc.softmax(score, T); $('at-out').textContent = T.toFixed(2);
    $('at').innerHTML = w.map((x, i) => `<line x1="260" y1="150" x2="${pos[i + 1][0]}" y2="${pos[i + 1][1]}" stroke="#2458e6" stroke-width="${1 + x * 22}" opacity="${.35 + x * .65}"/>`).join('') + names.map((n, i) => `<circle cx="${pos[i][0]}" cy="${pos[i][1]}" r="${i ? 22 : 28}" fill="${i ? '#fff' : '#ff7d63'}" stroke="#101b2b" stroke-width="3"/><text x="${pos[i][0]}" y="${pos[i][1] + 6}" text-anchor="middle" font-size="18" font-weight="800">${i + 1}</text>`).join('') + w.map((x, i) => `<text x="${pos[i + 1][0]}" y="${pos[i + 1][1] + (i % 2 ? 0 : 0) + 44}" text-anchor="middle" font-size="16" font-weight="700" fill="#101b2b">${Math.round(x * 100)}%</text>`).join('');
    $('at-table').innerHTML = w.map((x, i) => `<tr><td>${names[i + 1]}</td><td class="n">${score[i].toFixed(2)}</td><td class="n">${(x * 100).toFixed(1)}%</td></tr>`).join('');
    const top = w.indexOf(Math.max(...w)); $('at-say').textContent = `Store 1 listens most to ${names[top + 1]}, with ${Math.round(w[top] * 100)}% of the weight.`;
  };
  $('at-t').addEventListener('input', run); $('at-reset').addEventListener('click', () => { $('at-t').value = .5; run(); }); run();
}

// ---------- Delivery route: checks every order of the five customers ----------
if ($('route')) {
  const at = { Depot: [37.7749, -122.4194], A: [37.7840, -122.4090], B: [37.7640, -122.4310], C: [37.7890, -122.4000], D: [37.7790, -122.4290], E: [37.7690, -122.4190] };
  const rad = x => x * Math.PI / 180, km = (p, q) => { const [a, b] = at[p], [c, d] = at[q], h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); };
  let best = [Infinity]; const walk = (path, rest, len) => { if (!rest.length) { len += km(path.at(-1), 'Depot'); if (len < best[0]) best = [len, [...path, 'Depot']]; return; } rest.forEach(c => walk([...path, c], rest.filter(x => x !== c), len + km(path.at(-1), c))); };
  walk(['Depot'], ['A', 'B', 'C', 'D', 'E'], 0);
  const X = p => 45 + (at[p][1] + 122.431) / .031 * 330 , Y = p => 290 - (at[p][0] - 37.764) / .025 * 250;
  $('route').innerHTML = `<path d="M${best[1].map(p => `${X(p)} ${Y(p)}`).join('L')}" fill="none" stroke="#2458e6" stroke-width="4" stroke-linejoin="round"/>` + Object.keys(at).map(p => `<circle cx="${X(p)}" cy="${Y(p)}" r="17" fill="${p === 'Depot' ? '#ff7d63' : '#fff'}" stroke="#101b2b" stroke-width="3"/><text x="${X(p) + (p === 'Depot' ? 26 : 0)}" y="${Y(p) + 6}" text-anchor="${p === 'Depot' ? 'start' : 'middle'}" font-size="17" font-weight="800">${p}</text>`).join('');
  $('route-say').textContent = `The shortest loop is ${best[0].toFixed(2)} km: ${best[1].join(', ')}. This page checks all possible orders to confirm it.`;
}
