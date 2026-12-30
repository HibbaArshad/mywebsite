// Lab front page: a one-slider experiment, then search and filters for the catalogue.
{
  const demand = { demand: 40, demandSd: 12, lead: 9, leadSd: 2 }, svg = $('bench'), slider = $('bench-level'), levels = Array.from({ length: 200 }, (_, i) => .8 + i * .001), stock = levels.map(s => Calc.reorder({ ...demand, service: s }).safety);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, s = Number(slider.value) / 100, now = Calc.reorder({ ...demand, service: s }).safety; if (!W) return;
    const top = Math.max(...stock) * 1.08, X = v => 8 + (v - .8) / .2 * (W - 20), Y = v => H - 28 - v / top * (H - 44), pts = levels.map((v, i) => `${X(v).toFixed(1)} ${Y(stock[i]).toFixed(1)}`).join('L');
    svg.innerHTML = `<path d="M${X(.8)} ${H - 28}L${pts}L${X(levels.at(-1))} ${H - 28}Z" fill="#e6edfd"/><path d="M${pts}" fill="none" stroke="#2458e6" stroke-width="3"/><line x1="${X(s)}" x2="${X(s)}" y1="${Y(now)}" y2="${H - 28}" stroke="#e2553f" stroke-width="2" stroke-dasharray="5 4"/><circle cx="${X(s)}" cy="${Y(now)}" r="9" fill="#ff7d63" stroke="#101b2b" stroke-width="3"/><text x="8" y="${H - 7}" font-size="14" fill="#4c5a6e">80%</text><text x="${W - 12}" y="${H - 7}" text-anchor="end" font-size="14" fill="#4c5a6e">99.9%</text>`;
    $('bench-out').textContent = slider.value + '%'; const next = Calc.reorder({ ...demand, service: Math.min(.999, s + .01) }).safety;
    $('bench-say').textContent = s >= .999 ? `${now} units of buffer. The last tenths of a percent are the most expensive.` : `${now} units of buffer. One more point of service costs ${next - now} more.`;
  };
  slider.addEventListener('input', draw); const size = new ResizeObserver(draw); size.observe(svg); draw();
  // A second point travels along the curve, slower where each unit buys less service.
  const ride = t => { const path = svg.querySelector('path[stroke="#2458e6"]'); if (!path) return; let dot = svg.querySelector('.rider'); if (!dot) { dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('class', 'rider'); dot.setAttribute('r', 6); dot.setAttribute('fill', '#fff'); dot.setAttribute('stroke', '#2458e6'); dot.setAttribute('stroke-width', 4); svg.append(dot); } const p = path.getPointAtLength(path.getTotalLength() * (.5 - .5 * Math.cos(t * .7))); dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); };
  Motion.loop(svg, ride);

  const cards = [...document.querySelectorAll('.shelf li')], shelves = [...document.querySelectorAll('.shelf')];
  const run = () => {
    const words = $('find').value.toLowerCase().split(/\s+/).filter(Boolean), level = $('level').value; let n = 0;
    cards.forEach(c => { const t = (c.textContent + ' ' + c.dataset.words).toLowerCase(); c.hidden = !(words.every(w => t.includes(w)) && (!level || c.dataset.level === level)); n += !c.hidden; });
    shelves.forEach(s => { s.hidden = ![...s.querySelectorAll('li')].some(c => !c.hidden); });
    $('found').textContent = n ? `${n} of ${cards.length} shown` : 'Nothing matches. Try “stock”, “price” or “risk”.';
  };
  $('find').addEventListener('input', run); $('level').addEventListener('change', run); run();
}
