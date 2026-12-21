// The home page's opening: "Hi, I'm Jonah Offman!" written in track, one color
// per map line. Then every stroke of the lettering slides off to become its
// own piece of that line. transit.js calls it with the finished lines.
(() => {
  const NS = 'http://www.w3.org/2000/svg';

  // Single-stroke letters: [width, stroke, stroke, ...]. The baseline is y = 0,
  // capitals are 80 tall and small letters 50.
  const arch = 'M0,-32A18,18 0 0 1 36,-32V0';
  const LETTERS = {
    H: [44, 'M0,-80V0', 'M0,-40H44', 'M44,-80V0'],
    i: [0, 'M0,-50V0', 'M0,-73V-72'],
    ',': [2, 'M2,-3L-4,13'],
    I: [0, 'M0,-80V0'],
    "'": [0, 'M0,-80V-64'],
    m: [60, 'M0,-50V0', 'M0,-34A15,16 0 0 1 30,-34V0', 'M30,-34A15,16 0 0 1 60,-34V0'],
    J: [36, 'M36,-80V-20A18,20 0 0 1 0,-20'],
    o: [46, 'M23,-50A23,25 0 0 1 23,0A23,25 0 0 1 23,-50'],
    n: [36, 'M0,-50V0', arch],
    a: [42, 'M42,-25A21,25 0 0 0 0,-25A21,25 0 0 0 42,-25', 'M42,-50V0'],
    h: [36, 'M0,-80V0', arch],
    O: [64, 'M32,-80A32,40 0 0 1 32,0A32,40 0 0 1 32,-80'],
    f: [28, 'M28,-79A16,16 0 0 0 12,-63V0', 'M0,-50H26'],
    '!': [0, 'M0,-80V-24', 'M0,-1V0'],
  };
  const GAP = 21, SPACE = 44;
  // Which words go in which line's color, and on which row. The accent is the
  // one line that isn't a section of the site: the Wiggle.
  const WORDS = [
    { text: 'Hi,', line: 'accent', row: 0 }, { text: "I'm", line: 0, row: 0 },
    { text: 'Jonah', line: 1, row: 1 }, { text: 'Offman!', line: 2, row: 1 },
  ];
  const ROW_HEIGHT = 125;

  const WRITE = 900, HOLD = 1100, MOVE = 1300, STAGGER = 350; // ms
  const POINTS = 28;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const measure = document.createElementNS(NS, 'path');
  const sample = (path, from, to, n = POINTS) => Array.from({ length: n }, (_, i) => {
    const p = path.getPointAtLength(from + ((to - from) * i) / (n - 1));
    return [p.x, p.y];
  });

  // Lay out the words. Returns the strokes in reading order, and the width.
  function letter() {
    const strokes = [], x = [0, 0];
    let width = 0;
    for (const { text, line, row } of WORDS) {
      if (x[row]) x[row] += SPACE - GAP;
      for (const ch of text) {
        const [w, ...ds] = LETTERS[ch];
        for (const d of ds) {
          measure.setAttribute('d', d);
          const len = measure.getTotalLength();
          strokes.push({ line, len, pts: sample(measure, 0, len, line === 'accent' ? POINTS * 3 : POINTS).map(([px, py]) => [px + x[row], py + 80 + row * ROW_HEIGHT]) });
        }
        x[row] += w + GAP;
      }
      width = Math.max(width, x[row] - GAP);
    }
    return { strokes, width };
  }

  // svg: where to draw. lines: [{ path, color, reverse, accent }]; a line
  // with no path just fades away. box: { x, y, width }
  // for the words. thick/thin: stroke width as lettering and as track.
  // linger: ms to keep the finished track up while the page fades in under it.
  // Returns a function that skips to the end; done() runs once either way.
  window.playGreeting = ({ svg, lines, box, thick, thin, linger = 0, done }) => {
    const { strokes, width } = letter();
    const words = lines.filter((l) => !l.accent);
    const lineOf = (s) => (s.line === 'accent' ? lines.find((l) => l.accent) : words[s.line % words.length]);
    const k = box.width / width;
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'greeting');
    g.setAttribute('aria-hidden', 'true');
    svg.appendChild(g);

    // Give each stroke its share of its line, so together they cover all of it.
    lines.forEach((l) => {
      const mine = strokes.filter((s) => lineOf(s) === l);
      mine.forEach((s) => { s.color = l.color; });
      if (!l.path) return;
      if (l.reverse) mine.reverse();
      const size = (s) => Math.max(s.len, 14);
      const sum = mine.reduce((n, s) => n + size(s), 0);
      const total = l.path.getTotalLength();
      let at = 0;
      mine.forEach((s) => {
        const next = at + (size(s) / sum) * total;
        s.to = sample(l.path, at, next, s.pts.length);
        // Keep the stroke's ends the way round that crosses over least.
        const a = s.pts[0], b = s.pts[s.pts.length - 1], c = s.to[0], e = s.to[s.to.length - 1];
        if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) < 0) s.to.reverse();
        at = next;
      });
    });
    strokes.forEach((s, i) => {
      s.from = s.pts.map(([x, y]) => [box.x + x * k, box.y + y * k]);
      s.delay = i / (strokes.length - 1);
      s.el = document.createElementNS(NS, 'polyline');
      s.el.setAttribute('stroke', s.color);
      g.appendChild(s.el);
    });

    let raf = 0, last = 0, t = 0, over = false;
    const finish = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      removeEventListener('pointerdown', finish);
      removeEventListener('keydown', finish);
      done();
      const arrived = t >= WRITE + HOLD + MOVE + STAGGER;
      if (!linger || !arrived) { g.remove(); return; }
      g.style.transition = `opacity ${linger / 2}ms ${linger / 2}ms`;
      g.style.opacity = 0;
      setTimeout(() => g.remove(), linger);
    };
    const tick = (now) => {
      t += Math.min(50, last ? now - last : 0);
      last = now;
      const move = t - WRITE - HOLD;
      for (const s of strokes) {
        let pts = s.from, w = thick;
        if (move <= 0) {
          // Written stroke by stroke, left to right.
          const shown = clamp((t - s.delay * (WRITE - 250)) / 250);
          s.el.style.opacity = shown ? 1 : 0;
          pts = pts.slice(0, Math.max(2, Math.ceil(shown * pts.length)));
        } else {
          const m = ease(clamp((move - s.delay * STAGGER) / MOVE));
          if (s.to) pts = pts.map(([x, y], i) => [x + (s.to[i][0] - x) * m, y + (s.to[i][1] - y) * m]);
          w = thick + (thin - thick) * m;
          s.el.style.opacity = s.to ? 1 : 1 - m;
        }
        s.el.setAttribute('points', pts.map((p) => p.map((v) => v.toFixed(1)).join()).join(' '));
        s.el.setAttribute('stroke-width', w.toFixed(2));
      }
      if (move >= MOVE + STAGGER) finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // A click, tap or key press skips straight to the map.
    addEventListener('pointerdown', finish);
    addEventListener('keydown', finish);
    return finish;
  };
})();
