// Draws the home page's HTML line lists (_includes/transit-map.html) as a
// transit map. The network's shape is a nod to San Francisco's light rail:
// a diagonal trunk like Market Street, with branches out to the ocean,
// south through the hills, and back along the bay.
(() => {
  const nav = document.querySelector('.transit');
  if (!nav) return;
  const host = nav.querySelector('.transit-map');
  const NS = 'http://www.w3.org/2000/svg';
  const MIN_WIDTH = 720;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const read = (a) => ({
    name: a.textContent.trim(),
    href: a.getAttribute('href'),
    sub: a.dataset.sub || '',
    desc: a.dataset.desc || '',
    newTab: a.target === '_blank',
    contact: a.hasAttribute('data-contact'),
  });
  const contactIcons = nav.querySelector('.contact-template');
  const trunk = [...nav.querySelectorAll('[data-trunk] a')].map(read);
  const ROUTE_ORDER = ['west', 'southwest', 'south', 'bay'];
  const lines = [...nav.querySelectorAll('[data-line]')]
    .map((s) => ({
      id: s.dataset.line,
      name: s.dataset.name,
      color: s.dataset.color,
      route: ROUTE_ORDER.includes(s.dataset.route) ? s.dataset.route : 'west',
      planned: s.dataset.status === 'planned',
      stops: [...s.querySelectorAll('ol a')].map(read),
    }))
    // Order across the trunk bundle so branches peel off without crossing.
    .sort((a, b) => ROUTE_ORDER.indexOf(a.route) - ROUTE_ORDER.indexOf(b.route));

  // ---------- geometry ----------
  const W = 1000;
  const E = { x: 800, y: 36 };    // east end of the trunk
  const Wp = { x: 520, y: 316 };  // west end, where branches split
  // Trunk stations run from the east end to just short of the split.
  const stationAt = (i, count) => lerp(E, Wp, count > 1 ? (i / (count - 1)) * 0.78 : 0);
  const GAP = 7;                  // spacing between parallel lines
  const R = 30;                   // corner radius
  const N = { x: Math.SQRT1_2, y: Math.SQRT1_2 }; // normal to the trunk, pointing down-right

  const add = (p, q) => ({ x: p.x + q.x, y: p.y + q.y });
  const mul = (p, k) => ({ x: p.x * k, y: p.y * k });
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

  // Polyline -> SVG path with rounded corners.
  function roundedPath(pts) {
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], p = pts[i], b = pts[i + 1];
      const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y);
      const r = Math.min(R, la / 2, lb / 2);
      const p1 = lerp(p, a, r / la), p2 = lerp(p, b, r / lb);
      d += ` L${p1.x},${p1.y} Q${p.x},${p.y} ${p2.x},${p2.y}`;
    }
    const z = pts[pts.length - 1];
    return d + ` L${z.x},${z.y}`;
  }

  // Each route: full polyline for one line at trunk offset o, the segment its
  // stops sit on, and which way its labels go.
  function layout(line, o, bottom) {
    const e = add(E, o), w = add(Wp, o);
    const m = line.stops.length;
    switch (line.route) {
      case 'west': {
        const y = w.y;
        const x0 = w.x - 56, x1 = 56;
        const step = m > 1 ? Math.max(40, (x0 - x1) / (m - 1)) : 0;
        const stops = line.stops.map((_, i) => ({ x: x0 - i * step, y }));
        const end = { x: Math.min(x1, x0 - (m - 1) * step) - 26, y };
        return { pts: [e, w, end], stops, label: 'up', end };
      }
      case 'southwest': {
        const turn = add(w, { x: -76, y: 76 });
        const y0 = turn.y + 32;
        const step = 34;
        const stops = line.stops.map((_, i) => ({ x: turn.x, y: y0 + i * step }));
        const end = { x: turn.x, y: y0 + (m - 1) * step + 30 };
        return { pts: [e, w, turn, end], stops, label: 'left', end };
      }
      case 'south': {
        const y0 = w.y + 70;
        const step = 34;
        const stops = line.stops.map((_, i) => ({ x: w.x, y: y0 + i * step }));
        const end = { x: w.x, y: y0 + (m - 1) * step + 30 };
        return { pts: [e, w, end], stops, label: 'right', end };
      }
      case 'bay': {
        const corner = { x: e.x + 96, y: e.y };
        const y0 = Math.max(corner.y + 170, 270);
        const step = 34;
        const stops = line.stops.map((_, i) => ({ x: corner.x, y: y0 + i * step }));
        const end = { x: corner.x, y: y0 + (m - 1) * step + 30 };
        const from = add(stationAt(trunk.length - 1, trunk.length), o);
        return { pts: [from, e, corner, end], stops, label: 'left', end };
      }
    }
  }

  // ---------- drawing ----------
  const card = document.createElement('div');
  card.className = 'transit-card';
  card.hidden = true;
  nav.appendChild(card);

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function showCard(stop, color, a) {
    card.textContent = '';
    const h = document.createElement('strong');
    h.textContent = stop.name;
    card.appendChild(h);
    for (const [cls, text] of [['sub', stop.sub], ['desc', stop.desc]]) {
      if (!text) continue;
      const p = document.createElement('span');
      p.className = cls;
      p.textContent = text;
      card.appendChild(p);
    }
    if (stop.contact && contactIcons) {
      const icons = document.createElement('div');
      icons.className = 'card-icons';
      icons.append(contactIcons.content.cloneNode(true));
      card.appendChild(icons);
    }
    card.classList.toggle('interactive', stop.contact);
    card.style.setProperty('--c', color);
    card.hidden = false;
    const box = nav.getBoundingClientRect(), r = a.getBoundingClientRect();
    const beside = a.classList.contains('tm-dot') ? r.left + r.width / 2 + 14 : r.right + 10;
    let left = beside - box.left;
    if (left + card.offsetWidth > box.width) left = r.left - box.left - card.offsetWidth - 14;
    card.style.left = `${Math.max(0, left)}px`;
    card.style.top = `${r.top - box.top + r.height / 2 - 18}px`;
  }
  // A short delay before hiding lets the pointer cross into a card with links.
  let hideTimer = 0;
  const hideCard = () => { clearTimeout(hideTimer); card.hidden = true; };
  const hideSoon = () => { clearTimeout(hideTimer); hideTimer = setTimeout(hideCard, 220); };
  card.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  card.addEventListener('mouseleave', hideSoon);
  card.addEventListener('focusout', (e) => { if (!card.contains(e.relatedTarget)) hideSoon(); });

  function stopLink(stop, color, parent, trunkStation) {
    const attrs = { href: stop.href, class: 'tm-stop', 'aria-label': [stop.name, stop.sub].filter(Boolean).join(', ') };
    if (stop.newTab) Object.assign(attrs, { target: '_blank', rel: 'noopener' });
    const a = el('a', attrs, parent);
    // Trunk station cards sit beside the whole label; branch stop cards beside the dot.
    const anchor = () => (trunkStation ? a : a.querySelector('.tm-dot'));
    const show = () => { clearTimeout(hideTimer); showCard(stop, color, anchor()); };
    a.addEventListener('mouseenter', show);
    a.addEventListener('focus', show);
    a.addEventListener('mouseleave', hideSoon);
    a.addEventListener('blur', (e) => { if (!card.contains(e.relatedTarget)) hideSoon(); });
    return a;
  }

  let trains = [];
  let raf = 0;
  let visible = true;

  function draw() {
    cancelAnimationFrame(raf);
    trains = [];
    host.textContent = '';
    hideCard();
    if (host.clientWidth < MIN_WIDTH) {
      nav.classList.remove('has-map');
      measureStrips();
      return;
    }
    nav.classList.add('has-map');

    const n = lines.length;
    const offsets = lines.map((_, k) => mul(N, (k - (n - 1) / 2) * GAP));
    const routes = lines.map((l, k) => layout(l, offsets[k]));
    const H = Math.max(...routes.map((r) => r.end.y)) + 44;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tm', role: 'group', 'aria-label': 'Site map drawn as a transit map' }, host);
    const gLines = el('g', {}, svg);
    const gTrains = el('g', { 'aria-hidden': 'true' }, svg);
    const gStops = el('g', {}, svg);

    // Lines
    lines.forEach((l, k) => {
      const r = routes[k];
      const path = el('path', { d: roundedPath(r.pts), class: 'tm-line' + (l.planned ? ' planned' : ''), stroke: l.color }, gLines);
      if (!l.planned) trains.push({ path, len: path.getTotalLength(), color: l.color, t: (k * 0.37) % 1 });
    });

    // Trunk stations: a capsule across the whole bundle, label to the lower right.
    const spread = (n - 1) * GAP / 2 + 7;
    trunk.forEach((st, i) => {
      const p = stationAt(i, trunk.length);
      const a = stopLink(st, 'var(--fg)', gStops, true);
      const p1 = add(p, mul(N, -spread)), p2 = add(p, mul(N, spread));
      el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'tm-xfer-outer' }, a);
      el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'tm-xfer-inner tm-dot' }, a);
      // The first station sits where the bay line turns east, so its label
      // goes on the open side, up and to the left.
      const t = i === 0
        ? el('text', { x: p1.x - 10, y: p1.y - 2, 'text-anchor': 'end', class: 'tm-label tm-label-trunk' }, a)
        : el('text', { x: p2.x + 10, y: p2.y + 12, class: 'tm-label tm-label-trunk' }, a);
      t.textContent = st.name;
    });

    // Branch stops, labels and the line's bullet at its end.
    lines.forEach((l, k) => {
      const r = routes[k];
      l.stops.forEach((st, i) => {
        const p = r.stops[i];
        const a = stopLink(st, l.color, gStops);
        el('circle', { cx: p.x, cy: p.y, r: 6.5, class: 'tm-dot' + (l.planned ? ' planned' : ''), stroke: l.color }, a);
        let t;
        if (r.label === 'up') {
          t = el('text', { x: p.x + 4, y: p.y - 14, transform: `rotate(-45 ${p.x + 4} ${p.y - 14})`, class: 'tm-label' }, a);
        } else if (r.label === 'left') {
          t = el('text', { x: p.x - 16, y: p.y + 4.5, 'text-anchor': 'end', class: 'tm-label' }, a);
        } else {
          t = el('text', { x: p.x + 16, y: p.y + 4.5, class: 'tm-label' }, a);
        }
        t.textContent = st.name;
      });
      const b = el('g', { class: 'tm-bullet', transform: `translate(${r.end.x} ${r.end.y + (r.label === 'up' ? 0 : 14)})` }, gStops);
      el('circle', { r: 13, fill: l.color }, b);
      const letter = el('text', { y: 4.5, 'text-anchor': 'middle' }, b);
      letter.textContent = l.name.slice(0, 1);
      const name = el('text', {
        x: r.label === 'left' ? -20 : 20,
        y: 5,
        'text-anchor': r.label === 'left' ? 'end' : 'start',
        class: 'tm-bullet-name',
      }, b);
      if (r.label === 'up') { name.setAttribute('x', -13); name.setAttribute('y', 32); name.setAttribute('text-anchor', 'start'); }
      name.textContent = l.name + (l.planned ? ' · planned' : '');
    });

    // Trains: one per open line, shuttling end to end.
    trains.forEach((tr) => {
      tr.el = el('rect', { x: -13, y: -5.5, width: 26, height: 11, rx: 5.5, stroke: tr.color, class: 'tm-train' }, gTrains);
      place(tr);
    });
    if (!reduceMotion.matches) {
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(50, now - last) / 1000;
        last = now;
        if (visible) {
          trains.forEach((tr) => {
            tr.t = (tr.t + (dt * 42) / tr.len / 2) % 1;
            place(tr);
          });
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
  }

  // Back and forth along the path, turned to follow it.
  function place(tr) {
    const u = tr.t < 0.5 ? tr.t * 2 : 2 - tr.t * 2;
    const at = u * tr.len;
    const p = tr.path.getPointAtLength(at);
    const q = tr.path.getPointAtLength(Math.min(tr.len, at + 1));
    const p0 = tr.path.getPointAtLength(Math.max(0, at - 1));
    const ang = Math.atan2(q.y - p0.y, q.x - p0.x) * 180 / Math.PI;
    tr.el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${ang})`);
  }

  // Phones get strip maps instead of the drawn map. Tell each strip where its
  // first and last stations sit, so its train runs exactly between them.
  function measureStrips() {
    nav.querySelectorAll('.strip ol').forEach((ol) => {
      const stops = ol.querySelectorAll(':scope > li');
      if (stops.length < 2) { ol.classList.remove('has-train'); return; }
      const dot = (li) => li.offsetTop + parseFloat(getComputedStyle(li, '::before').top) + 9.5;
      const y0 = dot(stops[0]);
      const span = dot(stops[stops.length - 1]) - y0;
      ol.style.setProperty('--y0', `${y0}px`);
      ol.style.setProperty('--span', `${span}px`);
      ol.style.setProperty('--dur', `${Math.max(4, span / 45).toFixed(1)}s`);
      ol.classList.add('has-train');
    });
  }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);
  let lastW = 0;
  new ResizeObserver(() => {
    const w = host.clientWidth;
    if ((w >= MIN_WIDTH) !== (lastW >= MIN_WIDTH) || lastW === 0) draw();
    else if (w < MIN_WIDTH) measureStrips();
    lastW = w;
  }).observe(host);
  reduceMotion.addEventListener('change', draw);
})();
