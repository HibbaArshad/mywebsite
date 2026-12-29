// The cost surface: yearly cost of every stock policy, drawn in 3D on a plain canvas. Formula: Calc.policyCost.
{
  const P = { demand: 40, demandSd: 12, lead: 9, leadSd: 2, orderCost: 2500, holding: 240, shortage: 400 }, best = Calc.bestPolicy(P), N = 28, Q = [250, 1650], R = [300, 640];
  const cv = $('surface'), g = cv.getContext('2d'), q = $('surf-q'), r = $('surf-r'), at = (a, b) => Calc.policyCost({ ...P, quantity: a, point: b }).total, mix = (s, t) => s[0] + (s[1] - s[0]) * t;
  const cost = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => at(mix(Q, i / N), mix(R, j / N)))), lo = best.total, cap = lo * 2.1, height = c => Math.min(1, Math.max(0, (c - lo) / (cap - lo)));
  let turn = .72, moving = 0, W = 0, H = 0;
  const point = (x, y, z) => { const c = Math.cos(turn), s = Math.sin(turn), u = x - .5, v = y - .5, a = u * c - v * s, b = u * s + v * c, k = Math.min(W * .68, H * 1.12); return [W / 2 + a * k, H * .665 + b * k * .42 - (z - .2) * H * .44, b]; };
  const shade = z => { const s = [[111, 220, 240], [52, 120, 246], [38, 62, 150], [255, 125, 99]], t = Math.min(.999, z ** .6) * 3, i = Math.floor(t), f = t - i; return `rgb(${s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * f)).join()})`; };
  const draw = () => {
    if (!W) return; g.clearRect(0, 0, W, H); const cells = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => point(a / N, b / N, height(cost[a][b]))); cells.push({ p, d: point((i + .5) / N, (j + .5) / N, 0)[2], z: (height(cost[i][j]) + height(cost[i + 1][j + 1])) / 2 }); }
    cells.sort((a, b) => a.d - b.d).forEach(c => { g.beginPath(); c.p.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = shade(c.z); g.fill(); g.strokeStyle = 'rgba(13,24,42,.35)'; g.lineWidth = .7; g.stroke(); });
    const x = (Number(q.value) - Q[0]) / (Q[1] - Q[0]), y = (Number(r.value) - R[0]) / (R[1] - R[0]), z = height(at(Number(q.value), Number(r.value))), a = point(x, y, z), b = point(x, y, z + .28);
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(b[0], b[1], 9, 0, 7); g.fill(); g.fillStyle = '#ff7d63'; g.beginPath(); g.arc(b[0], b[1], 5.5, 0, 7); g.fill();
    g.font = '600 14px Figtree, sans-serif'; g.fillStyle = '#cbd5e3'; g.textAlign = 'center'; const t1 = point(.5, Math.cos(turn) > 0 ? 1.13 : -.13, 0), t2 = point(Math.sin(turn) > 0 ? 1.13 : -.13, .5, 0); g.fillText('Order size', t1[0], t1[1] + 16); g.fillText('Reorder point', t2[0], t2[1] + 16);
  };
  const show = () => { const a = Number(q.value), b = Number(r.value), c = Calc.policyCost({ ...P, quantity: a, point: b }), extra = c.total / best.total - 1; $('surf-q-out').textContent = a; $('surf-r-out').textContent = b; $('surf-say').textContent = extra < .005 ? `You found the bottom: about ${Math.round(c.total / 1000)},000 a year.` : `${Math.round(c.total / 1000)},000 a year, ${extra < .1 ? (extra * 100).toFixed(1) : Math.round(extra * 100)}% above the lowest cost.`; draw(); };
  const stop = () => { cancelAnimationFrame(moving); moving = 0; };
  [q, r].forEach(e => e.addEventListener('input', () => { stop(); show(); }));
  $('surf-find').addEventListener('click', () => { stop(); const a = Number(q.value), b = Number(r.value), t0 = performance.now(), end = [Math.round(best.quantity), Math.round(best.point)]; const go = now => { const t = calm ? 1 : Math.min(1, (now - t0) / 1100), e = 1 - (1 - t) ** 3; q.value = Math.round(a + (end[0] - a) * e); r.value = Math.round(b + (end[1] - b) * e); show(); if (t < 1) moving = requestAnimationFrame(go); }; moving = requestAnimationFrame(go); });
  let from = null; cv.addEventListener('pointerdown', e => { from = e.clientX; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (from === null) return; turn += (e.clientX - from) * .008; from = e.clientX; draw(); }); ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, () => { from = null; }));
  const size = new ResizeObserver(() => { W = cv.clientWidth; H = cv.clientHeight; const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); }); size.observe(cv); document.fonts?.ready.then(draw); show();
}
