// Draws equations with KaTeX (served from /vendor). Write TeX in <span class="tex"> or <div class="tex block">.
{
  const draw = box => box.querySelectorAll('.tex:not([data-done])').forEach(n => { const t = n.textContent; try { katex.render(t, n, { displayMode: n.classList.contains('block'), throwOnError: true }); } catch { n.textContent = t; } n.dataset.done = '1'; });
  // Long equations scroll sideways on phones: make those reachable with the keyboard.
  const reach = () => document.querySelectorAll('.tex.block').forEach(n => { if (n.scrollWidth > n.clientWidth + 1) { n.tabIndex = 0; n.setAttribute('role', 'group'); n.setAttribute('aria-label', 'Equation'); } else ['tabindex', 'role', 'aria-label'].forEach(a => n.removeAttribute(a)); });
  document.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) { draw(d); reach(); } }));
  document.querySelectorAll('.tex').forEach(n => { const d = n.closest('details'); if (!d || d.open) draw(n.parentElement); });
  reach(); addEventListener('resize', reach); document.fonts?.ready.then(reach);
}
