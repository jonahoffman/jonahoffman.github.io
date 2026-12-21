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
    name: a.dataset.name || a.textContent.trim(),
    href: a.getAttribute('href'),
    sub: a.dataset.sub || '',
    desc: a.dataset.desc || '',
    newTab: a.target === '_blank',
    contact: a.hasAttribute('data-contact'),
  });
  const contactIcons = nav.querySelector('.contact-template');
  const pages = [...nav.querySelectorAll('[data-pages] a')].map(read);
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
  // Shared stations run from the east end to just short of the split.
  const SHARED = 3;
  const stationAt = (i) => lerp(E, Wp, (i / (SHARED - 1)) * 0.78);
  const GAP = 7;                  // spacing between parallel lines
  const R = 30;                   // corner radius
  const N = { x: Math.SQRT1_2, y: Math.SQRT1_2 }; // normal to the trunk, pointing down-right

  // The Wiggle runs down the trunk with the other lines, leaves just past the
  // last station, takes three bends north, then goes straight out west.
  const WIGGLE_COLOR = '#3fa35c';
  const wiggle = (o) => {
    const e = add(E, o), y = 262;
    return [e, { x: e.x - (y - e.y), y }, ...[[514, y], [514, 214], [456, 214], [456, 167], [398, 167], [398, 120], [44, 120]]
      .map(([x, y]) => ({ x, y }))];
  };
  // A bike facing right, wheels resting on (0, 0).
  const BIKE = 'M-12.5,-5a5,5 0 1 0 10,0a5,5 0 1 0 -10,0 M2.5,-5a5,5 0 1 0 10,0a5,5 0 1 0 -10,0'
    + ' M-7.5,-5L-4,-12H4L-0.5,-5H-7.5 M-4.8,-14.5L-0.5,-5 M-7,-14.5H-3 M7.5,-5L3.5,-15H7';

  const add = (p, q) => ({ x: p.x + q.x, y: p.y + q.y });
  const mul = (p, k) => ({ x: p.x * k, y: p.y * k });
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

  // Polyline -> SVG path with rounded corners.
  function roundedPath(pts, radius = R) {
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], p = pts[i], b = pts[i + 1];
      const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y);
      const r = Math.min(radius, la / 2, lb / 2);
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
        const from = add(stationAt(SHARED - 1), o);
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
    let left = r.left + r.width / 2 + 14 - box.left;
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

  function stopLink(stop, color, parent) {
    const attrs = { href: stop.href, class: 'tm-stop', 'aria-label': [stop.name, stop.sub].filter(Boolean).join(', ') };
    if (stop.newTab) Object.assign(attrs, { target: '_blank', rel: 'noopener' });
    const a = el('a', attrs, parent);
    const show = () => { clearTimeout(hideTimer); showCard(stop, color, a.querySelector('.tm-dot')); };
    a.addEventListener('mouseenter', show);
    a.addEventListener('focus', show);
    a.addEventListener('mouseleave', hideSoon);
    a.addEventListener('blur', (e) => { if (!card.contains(e.relatedTarget)) hideSoon(); });
    return a;
  }

  let trains = [];
  let raf = 0;
  let visible = true;

  // The greeting plays once, on the first draw; drawing again cuts it short.
  const root = document.documentElement;
  let skipGreeting = null;
  function greet(options) {
    if (!root.classList.contains('greeting-on')) return;
    const done = () => root.classList.remove('greeting-on');
    if (window.playGreeting && lines.length) skipGreeting = window.playGreeting({ ...options, done });
    else done();
  }

  function draw() {
    if (skipGreeting) skipGreeting();
    nav.querySelector('.greeting-overlay')?.remove();
    cancelAnimationFrame(raf);
    trains = [];
    host.textContent = '';
    hideCard();
    if (host.clientWidth < MIN_WIDTH) {
      nav.classList.remove('has-map');
      measureStrips();
      greetStrips();
      return;
    }
    nav.classList.add('has-map');

    const n = lines.length;
    // Places across the trunk: the Wiggle on the outside, then each line.
    const slot = (k) => mul(N, (k - n / 2) * GAP);
    const offsets = lines.map((_, k) => slot(k + 1));
    const routes = lines.map((l, k) => layout(l, offsets[k]));
    const H = Math.max(...routes.map((r) => r.end.y)) + 44;

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tm', role: 'group', 'aria-label': 'Site map drawn as a transit map' }, host);
    const gLines = el('g', { class: 'tm-lines' }, svg);
    const gTrains = el('g', { 'aria-hidden': 'true' }, svg);
    const gStops = el('g', {}, svg);

    // Lines
    lines.forEach((l, k) => {
      const r = routes[k];
      const path = el('path', { d: roundedPath(r.pts), class: 'tm-line' + (l.planned ? ' planned' : ''), stroke: l.color }, gLines);
      if (!l.planned) trains.push({ path, len: path.getTotalLength(), color: l.color, t: (k * 0.37) % 1 });
    });

    // The Wiggle: San Francisco's bike route around the hills, with a bike for
    // a train.
    const corners = wiggle(slot(0));
    const track = el('path', { d: roundedPath(corners, 16), class: 'tm-line', stroke: WIGGLE_COLOR }, gLines);
    const gBike = el('g', { 'aria-hidden': 'true' });
    svg.insertBefore(gBike, gStops); // under the stations
    const bike = el('g', {}, gBike);
    for (const cls of ['tm-bike-halo', 'tm-bike-frame']) el('path', { d: BIKE, class: cls }, bike);
    trains.push({ path: track, len: track.getTotalLength(), el: bike, bike: true, t: 0.1 });
    const end = corners[corners.length - 1];
    const terminus = el('g', { transform: `translate(${end.x - 14} ${end.y})` }, gBike);
    el('circle', { r: 16, fill: WIGGLE_COLOR }, terminus);
    const badge = el('path', { d: BIKE, class: 'tm-bike-badge' }, terminus);
    const b = badge.getBBox(); // center the bike in the circle
    badge.setAttribute('transform', `scale(.8) translate(${-(b.x + b.width / 2)} ${-(b.y + b.height / 2)})`);

    // Stations where the lines meet: a blank capsule across the whole bundle.
    const spread = n * GAP / 2 + 7;
    const gMeet = el('g', { 'aria-hidden': 'true' }, gStops);
    for (let i = 0; i < SHARED; i++) {
      const p = stationAt(i);
      const p1 = add(p, mul(N, -spread)), p2 = add(p, mul(N, spread));
      for (const cls of ['tm-xfer-outer', 'tm-xfer-inner']) el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: cls }, gMeet);
    }

    // The Wiggle's stops: the site's main pages, along its straight stretch.
    pages.forEach((st, i) => {
      const x = 92 + (i * 250) / Math.max(1, pages.length - 1), y = end.y;
      const a = stopLink(st, WIGGLE_COLOR, gStops);
      el('circle', { cx: x, cy: y, r: 6.5, class: 'tm-dot', stroke: WIGGLE_COLOR }, a);
      el('text', { x: x + 4, y: y - 14, transform: `rotate(-45 ${x + 4} ${y - 14})`, class: 'tm-label tm-label-page' }, a).textContent = st.name;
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
      if (!tr.bike) tr.el = el('rect', { x: -13, y: -5.5, width: 26, height: 11, rx: 5.5, stroke: tr.color, class: 'tm-train' }, gTrains);
      place(tr);
    });
    greet({
      svg,
      lines: [...gLines.children].map((path, k) => (lines[k]
        ? { path, color: lines[k].color, reverse: lines[k].route !== 'bay' }
        : { path, color: WIGGLE_COLOR, accent: true, reverse: true })),
      box: { x: 95, y: 45, width: 810 },
      thick: 13,
      thin: 6,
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
    // The bike stays upright and turns around at each end.
    if (tr.bike) {
      tr.el.setAttribute('transform', `translate(${p.x} ${p.y}) scale(${tr.t < 0.5 ? -1 : 1} 1)`);
      return;
    }
    const q = tr.path.getPointAtLength(Math.min(tr.len, at + 1));
    const p0 = tr.path.getPointAtLength(Math.max(0, at - 1));
    const ang = Math.atan2(q.y - p0.y, q.x - p0.x) * 180 / Math.PI;
    tr.el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${ang})`);
  }

  // Phones get strip maps instead of the drawn map. Tell each strip where its
  // first and last stations sit, so its train runs exactly between them.
  function measureStrips() {
    const start = nav.querySelector('.strip-pages li');
    if (start && !start.querySelector('.strip-bike')) {
      const svg = el('svg', { class: 'strip-bike', viewBox: '-15 -17.5 30 20', 'aria-hidden': 'true' }, start);
      for (const cls of ['tm-bike-halo', 'tm-bike-frame']) el('path', { d: BIKE, class: cls }, svg);
    }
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

  // On phones the words become the strips' vertical lines, on a layer above them.
  function greetStrips() {
    if (!root.classList.contains('greeting-on')) return;
    const box = nav.getBoundingClientRect();
    const svg = el('svg', { class: 'greeting-overlay', viewBox: `0 0 ${box.width} ${box.height}` }, nav);
    const target = (strip, rest) => {
      const ol = strip.querySelector('ol').getBoundingClientRect();
      const bullet = strip.querySelector('.bullet').getBoundingClientRect();
      const last = strip.querySelector('li:last-child').getBoundingClientRect();
      const x = ol.left - box.left + 13;
      const path = el('path', { d: `M${x},${bullet.top + bullet.height / 2 - box.top}V${last.top - box.top + 20}`, fill: 'none' }, svg);
      return { path, ...rest };
    };
    const targets = lines.map((l) => target(nav.querySelector(`[data-line="${l.id}"]`), { color: l.color }));
    targets.push(target(nav.querySelector('.strip-pages'), { color: WIGGLE_COLOR, accent: true }));
    greet({ svg, lines: targets, box: { x: 6, y: 20, width: box.width - 12 }, thick: 7, thin: 6, linger: 1000 });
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
