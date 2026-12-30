// Movement for every illustration. Loops run only while they are on screen, and each has a pause button.
// Visitors whose device asks for less motion see still pictures until they press Play.
const Motion = (() => {
  let on = !calm; try { const s = localStorage.getItem('motion'); if (s) on = s === 'on'; } catch { /* storage blocked */ }
  const root = document.documentElement, loops = [], buttons = []; let raf = 0, last = 0;
  const face = () => { root.classList.toggle('move', on); root.classList.toggle('still', !on); buttons.forEach(b => { b.innerHTML = `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="${on ? 'M3 1h4v14H3zM9 1h4v14H9z' : 'M3 1l11 7-11 7z'}"/></svg>${on ? 'Pause' : 'Play'} motion`; }); };
  const tick = now => { const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now; raf = 0; if (!on) return; let any = false; loops.forEach(l => { if (l.seen) { any = true; l.t += dt; l.frame(l.t, dt); } }); if (any) raf = requestAnimationFrame(tick); };
  const wake = () => { if (!raf && on) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const button = after => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mv'; b.addEventListener('click', () => { on = !on; try { localStorage.setItem('motion', on ? 'on' : 'off'); } catch { /* storage blocked */ } face(); wake(); }); buttons.push(b); after.after(b); face(); return b; };
  const loop = (el, frame, { after = el } = {}) => { const l = { frame, t: 0, seen: false }; loops.push(l); new IntersectionObserver(e => { l.seen = e.at(-1).isIntersecting; if (l.seen) wake(); }).observe(el); if (after) button(after); return l; };
  face(); return { loop, button, on: () => on };
})();
{
  const NS = 'http://www.w3.org/2000/svg', soft = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, wave = t => .5 - .5 * Math.cos(t), add = (p, tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; }, put = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
  // Replaces a still picture with a canvas of the same shape and description.
  const stage = (svg, ratio) => { const c = document.createElement('canvas'), g = c.getContext('2d'), s = { c, g, W: 0, H: 0, draw: () => {} }; c.setAttribute('role', 'img'); c.setAttribute('aria-label', svg.getAttribute('aria-label')); c.style.cssText = `display:block;width:100%;aspect-ratio:${ratio};min-height:290px`; svg.replaceWith(c); new ResizeObserver(() => { s.W = c.clientWidth; s.H = c.clientHeight; const d = Math.min(2, devicePixelRatio || 1); c.width = s.W * d; c.height = s.H * d; g.setTransform(d, 0, 0, d, 0, 0); s.draw(); }).observe(c); document.fonts?.ready.then(() => s.draw()); return s; };
  const word = (g, t, x, y, { size = 14, bold, align = 'left', color = '#cbd5e3', halo } = {}) => { g.font = `${bold ? 700 : 500} ${size}px Figtree, sans-serif`; g.textAlign = align; if (halo) { g.strokeStyle = '#101b2b'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeText(t, x, y); } g.fillStyle = color; g.fillText(t, x, y); };

  // ---------- 900 strategies while the market changes ----------
  const strategies = svg => {
    const base = { products: [{ name: 'A', price: 40, cost: 25, demand: 5200, hours: .5 }, { name: 'B', price: 90, cost: 57, demand: 2600, hours: 1 }, { name: 'C', price: 190, cost: 118, demand: 900, hours: 2 }], segments: [{ name: 'x', share: 35, react: 1.5, serve: 1 }, { name: 'y', share: 45, react: 1, serve: 1.5 }, { name: 'z', share: 20, react: .6, serve: 4 }], channels: [{ name: 's', share: 50, fee: 3, ship: 2 }, { name: 'o', share: 30, fee: 6, ship: 5 }, { name: 'p', share: 20, fee: 14, ship: 1 }], eps: 2, fixed: 90000, cac: 30, spendRef: 30000, perCustomer: 2.5, capacity: 12500, growth: 0, sigma: 15 };
    const now = { price: 0, discount: 5, marketing: 30000 }, lim = { price: 10, discount: 12, marketing: 2 }, r = Calc.rng(3), plans = Array.from({ length: 900 }, () => ({ price: -10 + 20 * r(), discount: 12 * r(), marketing: 60000 * r() }));
    const markets = [['A normal month', {}], ['Demand rises 15%', { growth: 15 }], ['Product costs rise 6%', { products: base.products.map(p => ({ ...p, cost: p.cost * 1.06 })) }], ['Customers react more to price', { eps: 2.8 }], ['Demand falls 15%', { growth: -15 }]].map(([n, x]) => ({ n, m: { ...base, ...x } })), xy = (m, d) => { const t = Biz.twin(m, d); return [t.revenue, t.profit]; };
    // One small calculation at a time, so that the page stays responsive.
    const jobs = markets.flatMap(k => [() => { k.dots = plans.map(d => xy(k.m, d)); }, () => { k.top = xy(k.m, Biz.bestStrategy(k.m, now, 'revenue', lim)); }, () => { k.win = xy(k.m, Biz.bestStrategy(k.m, now, 'profit', lim)); k.now = xy(k.m, now); }]);
    const start = () => {
      const all = markets.flatMap(k => [...k.dots, k.top, k.win]), x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), y1 = Math.max(...all.map(p => p[1])), s = stage(svg, '620/440'), g = s.g; let time = 0;
      s.draw = () => {
        const { W, H } = s; if (!W) return; const X = v => 14 + (v - x0) / (x1 - x0) * (W - 44), Y = v => H - 30 - (v - y0) / (y1 - y0) * (H - 84), STAY = 1.8, GO = 2.6, k = Math.floor(time / (STAY + GO)), f = time % (STAY + GO), a = markets[k % markets.length], b = markets[(k + 1) % markets.length], part = (i, lag) => soft(Math.min(1, Math.max(0, (f - STAY - lag * (i * 37 % 100) / 100) / (GO - lag)))), mid = (p, q, e) => [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e];
        g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(255,125,99,.12)'; g.fillRect(0, Y(0), W, H - 22 - Y(0)); g.strokeStyle = '#8b99ad'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke();
        a.dots.forEach((p, i) => { const q = mid(p, b.dots[i], part(i, .9)); g.fillStyle = q[1] < 0 ? 'rgba(255,146,124,.5)' : 'rgba(103,212,238,.45)'; g.beginPath(); g.arc(X(q[0]), Y(q[1]), W < 480 ? 2 : 2.9, 0, 7); g.fill(); });
        const e = part(0, .9), ring = time * .7 % 1; [['now', 'Today', '#fff', 14, 'left', 5], ['top', 'Most revenue', '#ff7d63', 6, 'right', 28], ['win', 'Most profit', '#6f97ff', 14, 'left', -9]].forEach(([id, t, c, dx, al, dy]) => { const q = mid(a[id], b[id], e), x = X(q[0]), y = Y(q[1]); g.strokeStyle = c; g.globalAlpha = 1 - ring; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8 + ring * 15, 0, 7); g.stroke(); g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.strokeStyle = '#101b2b'; g.lineWidth = 2.5; g.stroke(); word(g, t, x + dx, y + dy, { size: W < 480 ? 14 : 16, bold: 1, align: al, color: '#fff', halo: 1 }); });
        word(g, 'Profit ↑', 0, 14); word(g, 'No profit', 4, Y(0) - 7, { halo: 1 }); word(g, 'Revenue →', W, H - 4, { align: 'right' }); g.globalAlpha = Math.min(1, Math.abs(e - .5) * 4); word(g, e < .5 ? a.n : b.n, W, 16, { size: W < 480 ? 15 : 18, bold: 1, align: 'right', color: '#ffd36e' }); g.globalAlpha = 1;
      };
      Motion.loop(s.c, t => { time = t; s.draw(); }); s.draw();
    };
    const next = () => { const j = jobs.shift(); if (!j) return start(); j(); setTimeout(next, 12); }; setTimeout(next, 60);
  };

  // ---------- New stock futures, drawn day by day ----------
  const futures = svg => {
    const P = { d: 40, sd: 12, lead: 9, leadSd: 2, D: 14600, K: 2500, h: 240, pen: 400, c: 1200 }, R = 533, DAYS = 110, s = stage(svg, '620/410'), g = s.g; let round = -1, runs = [], bad = 0, empty = [], time = 6.2;
    const deal = n => { round = n; runs = Array.from({ length: 28 }, (_, i) => Supply.runPolicy(P, { type: 'QR', Q: 586, R }, { days: DAYS, seed: n * 28 + i + 11, start: 900 }).rows.map(r => r.hand)); const rank = runs.map(r => r.filter(v => v <= 0).length * 1000 - Math.min(...r)); bad = rank.indexOf(Math.max(...rank)); empty = runs.map(r => r.findIndex(v => v <= 0)); };
    s.draw = () => {
      const { W, H } = s, DRAW = 6.2, ALL = 8, n = Math.floor(time / ALL), f = time % ALL; if (!W) return; if (n !== round) deal(n); const day = Math.min(DAYS - 1, f / DRAW * (DAYS - 1)), end = Math.floor(day), part = day - end, X = i => 4 + i / (DAYS - 1) * (W - 14), Y = v => H - 30 - v / 1000 * (H - 58);
      g.clearRect(0, 0, W, H); g.setLineDash([6, 6]); g.strokeStyle = '#ffd36e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, Y(R)); g.lineTo(W, Y(R)); g.stroke(); g.setLineDash([]); g.strokeStyle = '#74839a'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke();
      const fade = Math.min(1, (ALL - f) / .6), at = r => r[end] + ((r[end + 1] ?? r[end]) - r[end]) * part, order = runs.map((_, i) => i).filter(i => i !== bad).concat(bad);
      order.forEach(i => { const r = runs[i], hot = i === bad; g.globalAlpha = fade * (hot ? 1 : .32); g.strokeStyle = hot ? '#ff7d63' : '#67d4ee'; g.lineWidth = hot ? 3 : 1.3; g.lineJoin = 'round'; g.beginPath(); for (let d = 0; d <= end; d++) d ? g.lineTo(X(d), Y(r[d])) : g.moveTo(X(0), Y(r[0])); g.lineTo(X(day), Y(at(r))); g.stroke(); g.globalAlpha = fade * (hot ? 1 : .8); g.fillStyle = hot ? '#ff7d63' : '#67d4ee'; g.beginPath(); g.arc(X(day), Y(at(r)), hot ? 6 : 2.6, 0, 7); g.fill(); }); g.globalAlpha = 1;
      const out = empty.filter(d => d >= 0 && d <= day).length; word(g, 'Reorder point', W, Y(R) - 8, { align: 'right', color: '#ffd36e', halo: 1 }); word(g, `Day ${end + 1}`, 0, H - 6, { bold: 1, color: '#fff' }); word(g, 'Day 110', W, H - 6, { align: 'right' }); word(g, `${out} of 28 futures ran out of stock`, W, 15, { size: W < 480 ? 14 : 16, bold: 1, align: 'right', color: out ? '#ff9d88' : '#cbd5e3', halo: 1 });
    };
    // The picture opens complete, then starts again with new futures.
    Motion.loop(s.c, t => { time = 7.1 + t; s.draw(); }); s.draw();
  };

  // ---------- A point that travels along a curve; "slope" adds the tangent ----------
  const ride = (svg, slope) => {
    const path = [...svg.querySelectorAll('path')].find(p => p.getAttribute('stroke') === '#2458e6'), L = path.getTotalLength(), box = add(svg, 'g', { 'aria-hidden': 'true' }), line = slope && add(box, 'path', { stroke: '#0e7490', 'stroke-width': 3, 'stroke-linecap': 'round' }), dot = add(box, 'circle', { r: 7, fill: '#fff', stroke: '#2458e6', 'stroke-width': 4 });
    const place = t => { const at = L * (.04 + .92 * wave(t * .75 + 1)), p = path.getPointAtLength(at); put(dot, { cx: p.x, cy: p.y }); if (line) { const a = path.getPointAtLength(Math.max(0, at - 3)), b = path.getPointAtLength(Math.min(L, at + 3)), k = 44 / (Math.hypot(b.x - a.x, b.y - a.y) || 1); put(line, { d: `M${p.x - (b.x - a.x) * k} ${p.y - (b.y - a.y) * k}L${p.x + (b.x - a.x) * k} ${p.y + (b.y - a.y) * k}` }); } };
    place(0); Motion.loop(svg, place);
  };

  // ---------- Lines of equal profit move across the allowed plans ----------
  const plan = (svg, n) => {
    const X = x => 44 + x * 4.4, Y = y => 262 - y * 2.75, defs = add(svg, 'defs', {}), clip = add(defs, 'clipPath', { id: 'allowed-' + n }); add(clip, 'path', { d: svg.querySelector('path').getAttribute('d') });
    const area = document.createElementNS(NS, 'g'); area.setAttribute('clip-path', `url(#allowed-${n})`); svg.querySelector('path').after(area); const fill = add(area, 'path', { fill: '#8fb0f7', 'fill-opacity': .55 }), line = add(area, 'path', { stroke: '#101b2b', 'stroke-width': 3 }), say = add(svg, 'text', { x: 430, y: 20, 'text-anchor': 'end', 'font-size': 17, 'font-weight': 700, fill: '#101b2b' }), dot = [...svg.querySelectorAll('circle')].at(-1);
    const place = t => { const f = t % 6.4, v = 2600 * soft(Math.min(1, f / 4.4)); put(fill, { d: `M${X(0)} ${Y(0)}L${X(0)} ${Y(v / 30)}L${X(v / 40)} ${Y(0)}Z` }); put(line, { d: `M${X(0)} ${Y(v / 30)}L${X(v / 40)} ${Y(0)}` }); say.textContent = `Profit ${Math.round(v / 10) * 10 >= 1000 ? (Math.round(v / 10) * 10).toLocaleString('en-US') : Math.round(v / 10) * 10}`; put(dot, { r: f > 4.4 ? 9 + 3 * Math.abs(Math.sin((f - 4.4) * 4.7)) : 9 }); };
    place(4.4); Motion.loop(svg, t => place(t + 4.4));
  };

  // ---------- A van on the shortest route ----------
  const drive = svg => { const path = svg.querySelector('path[stroke="#2458e6"]'); if (!path) return; const L = path.getTotalLength(), trail = path.cloneNode(); put(trail, { stroke: '#67d4ee', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-dasharray': `46 ${L}` }); path.after(trail); const van = add(svg, 'circle', { r: 8, fill: '#101b2b', stroke: '#fff', 'stroke-width': 3 }), place = t => { const s = t * 95 % L, p = path.getPointAtLength(s); put(van, { cx: p.x, cy: p.y }); put(trail, { 'stroke-dashoffset': Math.min(0, 46 - s) }); }; place(0); Motion.loop(svg, place); };

  // ---------- Result charts: drawn once when they appear, then they glide to each new result ----------
  const KEYS = ['cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'x1', 'x2', 'y1', 'y2', 'd'], NUM = /-?\d+(?:\.\d+)?(?:e-?\d+)?/g, parts = v => (v.match(NUM) || []).map(Number), form = v => v.replace(NUM, '#');
  const read = svg => [...svg.querySelectorAll('*:not(.rider)')].map(e => { const a = {}; for (const k of KEYS) if (e.hasAttribute(k)) a[k] = e.getAttribute(k); return { e, tag: e.tagName, a }; });
  const glide = svg => {
    let old = read(svg), raf = 0; const seen = { yes: false };
    new MutationObserver(m => {
      if (!m.some(x => x.target === svg)) return; cancelAnimationFrame(raf); const next = read(svg), before = old; old = next; if (!Motion.on() || !seen.yes || before.length !== next.length || next.length > 1500) return;
      const moves = []; next.forEach((n, i) => { const b = before[i]; if (b.tag !== n.tag) return; for (const k in n.a) { const from = b.now?.[k] ?? b.a[k], to = n.a[k]; if (from === undefined || from === to) continue; const p = parts(from), q = parts(to); if (p.length === q.length && form(from) === form(to) && !/a/i.test(k === 'd' ? to : '')) moves.push({ n, k, p, q, to }); } });
      if (!moves.length) return; const t0 = performance.now(), step = now => { const t = Math.min(1, Math.max(0, (now - t0) / 420)), e = 1 - (1 - t) ** 3; moves.forEach(({ n, k, p, q, to }) => { let i = 0; const v = t === 1 ? to : to.replace(NUM, () => { const x = p[i] + (q[i] - p[i]) * e; i++; return x.toFixed(2); }); n.e.setAttribute(k, v); (n.now ??= {})[k] = v; }); if (t < 1) raf = requestAnimationFrame(step); }; step(t0);
    }).observe(svg, { childList: true });
    return seen;
  };
  const bars = box => { const get = () => [...box.querySelectorAll('i')].map(i => i.style.width); let old = get(); const grow = (from, ms) => box.querySelectorAll('i').forEach((i, k) => { if (i.style.width && from[k] !== i.style.width) i.animate([{ width: from[k] ?? '0%' }, { width: i.style.width }], { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)' }); }), seen = { yes: false }; new MutationObserver(() => { const from = old; old = get(); if (Motion.on() && seen.yes) grow(from, 420); }).observe(box, { childList: true }); return [seen, () => grow([], 1000)]; };
  const first = (el, seen, play) => { const o = new IntersectionObserver(e => { if (!e.at(-1).isIntersecting) return; o.disconnect(); seen.yes = true; if (Motion.on()) play(); }, { threshold: .2 }); o.observe(el); };

  addEventListener('DOMContentLoaded', () => {
    let n = 0; document.querySelectorAll('[data-move]').forEach(e => { const k = e.dataset.move; if (k === 'strategies') strategies(e); else if (k === 'futures') futures(e); else if (k === 'plan') plan(e, ++n); else ride(e, k === 'slope'); });
    document.querySelectorAll('main svg[role="img"]:not([data-move]):not(#net):not(#zd):not(#flow):not(#route)').forEach(e => { if (e.id === 'n-map') return; first(e, glide(e), () => e.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)' })); });
    document.querySelectorAll('main .bars').forEach(e => { const [s, play] = bars(e); first(e, s, play); });
    if ($('route')) drive($('route')); if ($('n-map')) Motion.button($('n-map'));
  });
}
