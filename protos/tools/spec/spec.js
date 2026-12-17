// Protos product specs: the contents list, the tracker's counts and filter. npm run specs copies this into each
// spec's <script id="spec-js">, so edit it here. The page reads fine without it.
(function () {
  var toc = document.querySelector('nav.toc ol');
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id] > h2'));
  if (toc && !toc.children.length) {
    sections.forEach(function (h) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = '#' + h.parentNode.id; a.textContent = h.textContent; li.appendChild(a); toc.appendChild(li);
    });
  }
  var links = toc ? toc.querySelectorAll('a') : [];
  if ('IntersectionObserver' in window && links.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        Array.prototype.forEach.call(links, function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '0px 0px -70% 0px' });
    sections.forEach(function (h) { io.observe(h.parentNode); });
  }
  // the feature tracker: counts by status, a progress bar, and a filter
  var rows = Array.prototype.slice.call(document.querySelectorAll('table.tracker tbody tr[data-status]'));
  var bar = document.querySelector('.tracker-bar');
  if (!rows.length || !bar) return;
  var order = ['built', 'partial', 'planned', 'dropped'], label = { built: 'Built', partial: 'Partial', planned: 'Planned', dropped: 'Dropped' };
  var n = {}; order.forEach(function (s) { n[s] = 0; });
  rows.forEach(function (r) { var s = r.getAttribute('data-status'); if (s in n) n[s]++; });
  var live = rows.length - n.dropped;
  var prog = document.createElement('div'); prog.className = 'progress'; prog.setAttribute('aria-hidden', 'true');
  ['built', 'partial', 'planned'].forEach(function (s) { var sp = document.createElement('span'); sp.className = 'p-' + s; sp.style.width = (live ? (100 * n[s] / live) : 0) + '%'; prog.appendChild(sp); });
  bar.parentNode.insertBefore(prog, bar);
  function show(which) {
    rows.forEach(function (r) { r.style.display = which === 'all' || r.getAttribute('data-status') === which ? '' : 'none'; });
    Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-show') === which)); });
  }
  var all = document.createElement('button'); all.type = 'button'; all.setAttribute('data-show', 'all'); all.textContent = 'All ' + rows.length; bar.appendChild(all);
  order.forEach(function (s) {
    if (!n[s]) return;
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-show', s); b.textContent = label[s] + ' ' + n[s]; bar.appendChild(b);
  });
  bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) show(b.getAttribute('data-show')); });
  show('all');
})();
