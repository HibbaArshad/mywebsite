// Shared by every page: menu, contact address, publication and project filters.
// Set the public contact address here. Leave it empty to show "to be added".
const EMAIL = '';
document.documentElement.classList.add('js');
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Menu ----------
{
  const button = document.querySelector('.menu-toggle'), nav = $('site-nav');
  const groups = [...nav.querySelectorAll('details')];
  const setOpen = open => { nav.classList.toggle('open', open); button.setAttribute('aria-expanded', String(open)); };
  button.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) { setOpen(false); groups.forEach(g => g.open = false); } });
  groups.forEach(g => g.addEventListener('toggle', () => { if (g.open) groups.forEach(o => { if (o !== g) o.open = false; }); }));
  document.addEventListener('click', e => { groups.forEach(g => { if (!g.contains(e.target)) g.open = false; }); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const g = groups.find(x => x.open);
    if (g) { g.open = false; g.querySelector('summary').focus(); }
    else if (nav.classList.contains('open')) { setOpen(false); button.focus(); }
  });
  document.querySelectorAll('[data-email]').forEach(n => {
    if (EMAIL) { const a = document.createElement('a'); a.className = 'mail'; a.href = 'mailto:' + EMAIL; a.textContent = EMAIL; n.replaceChildren(a); }
  });
  $('year').textContent = new Date().getFullYear();
}

// ---------- Publications: filters ----------
if ($('pub-year')) {
  const items = [...document.querySelectorAll('[data-year]')];
  const run = () => {
    let n = 0;
    for (const i of items) { i.hidden = !(i.textContent.toLowerCase().includes($('pub-find').value.trim().toLowerCase()) && (!$('pub-year').value || i.dataset.year === $('pub-year').value) && (!$('pub-topic').value || i.dataset.topics.split('|').includes($('pub-topic').value))); n += !i.hidden; }
    $('pub-count').textContent = n ? `Showing ${n} of ${items.length} papers` : 'No paper matches. Try fewer filters.';
  };
  $('pub-year').addEventListener('change', run); $('pub-topic').addEventListener('change', run); $('pub-find').addEventListener('input', run); run();
}


// ---------- Filter for project and article lists ----------
if ($('filter')) {
  const items = [...document.querySelectorAll('[data-kind]')];
  $('filter').addEventListener('change', e => items.forEach(i => { i.hidden = Boolean(e.target.value) && i.dataset.kind !== e.target.value; }));
}
// ---------- Open the project that a link points to ----------
{
  const open = () => { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d && d.tagName === 'DETAILS') { d.open = true; d.scrollIntoView(); } };
  addEventListener('hashchange', open); open();
}
