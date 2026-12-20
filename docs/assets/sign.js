// Dot-matrix station sign on the home page. Each message is drawn with a
// hand-made 5x7 dot font; the messages come from the sign's data-messages
// (set as `sign` in index.md); a long one wraps onto two lines. Each message holds, then the sign goes dark
// for a moment before the next one.
(function () {
  const sign = document.querySelector(".sign");
  if (!sign) return;
  const canvas = sign.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const messages = JSON.parse(sign.dataset.messages || "[]").map((m) => String(m).toUpperCase());
  if (!messages.length) return;

  const G = {
    A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
    C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
    D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
    G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
    H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
    J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
    K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
    N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
    O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
    Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
    R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
    T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
    W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
    X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
    Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
    Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
    " ": ["...", "...", "...", "...", "...", "...", "..."],
    ".": [".", ".", ".", ".", ".", ".", "#"],
    ",": ["..", "..", "..", "..", "..", ".#", "#."],
    "'": ["#", "#", ".", ".", ".", ".", "."],
    "!": ["#", "#", "#", "#", "#", ".", "#"],
    ":": [".", ".", "#", ".", "#", ".", "."],
    "-": ["...", "...", "...", "###", "...", "...", "..."],
    "·": [".", ".", ".", "#", ".", ".", "."],
  };

  // Turn a line of text into columns of dots (each column is 7 booleans).
  function columns(text) {
    const cols = [];
    [...text].forEach((ch, i) => {
      const g = G[ch] || G[" "];
      if (i) cols.push(Array(7).fill(false));
      for (let x = 0; x < g[0].length; x++) cols.push(g.map((row) => row[x] === "#"));
    });
    return cols;
  }

  // A message wider than MAX_W dots goes onto two lines, split between words
  // where the longer line is shortest. Returns one column list per line.
  const MAX_W = 80;
  function layout(text) {
    const one = columns(text);
    const words = text.split(" ");
    if (one.length <= MAX_W || words.length < 2) return [one];
    let best = null;
    for (let k = 1; k < words.length; k++) {
      const lines = [words.slice(0, k).join(" "), words.slice(k).join(" ")].map(columns);
      const w = Math.max(lines[0].length, lines[1].length);
      if (!best || w < best.w) best = { w, lines };
    }
    return best.lines;
  }

  const bitmaps = messages.map(layout);
  const PAD_X = 3, PAD_Y = 2, LINE_GAP = 2;
  const LINES = Math.max(...bitmaps.map((b) => b.length));
  const ROWS = LINES * 7 + (LINES - 1) * LINE_GAP + PAD_Y * 2;
  const COLS = Math.max(...bitmaps.flat().map((l) => l.length)) + PAD_X * 2;
  let pitch = 0, current = null;

  function size() {
    const w = canvas.clientWidth;
    pitch = w / COLS;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(ROWS * pitch * dpr);
    canvas.style.height = ROWS * pitch + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(current);
  }

  // Which dots are lit for a message: each line centred across, the block of
  // lines centred down.
  function litGrid(bitmap) {
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    if (!bitmap) return grid;
    const height = bitmap.length * 7 + (bitmap.length - 1) * LINE_GAP;
    let top = Math.floor((ROWS - height) / 2);
    bitmap.forEach((line) => {
      const left = Math.floor((COLS - line.length) / 2);
      line.forEach((col, x) => col.forEach((on, y) => { if (on) grid[top + y][left + x] = true; }));
      top += 7 + LINE_GAP;
    });
    return grid;
  }

  function draw(bitmap) {
    current = bitmap;
    const css = getComputedStyle(sign);
    const on = css.getPropertyValue("--dot-on").trim() || "#ffae1a";
    const off = css.getPropertyValue("--dot-off").trim() || "#2a2013";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const grid = litGrid(bitmap);
    const r = pitch * 0.36;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? on : off;
      ctx.shadowColor = on;
      ctx.shadowBlur = pass ? pitch * 0.9 : 0;
      ctx.beginPath();
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (grid[y][x] !== !!pass) continue;
          const cx = (x + 0.5) * pitch, cy = (y + 0.5) * pitch;
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
  }

  // Timeline: hold the first message, go dark, hold the next message, repeat.
  const HOLD_FIRST = 4000, HOLD = 3000, DARK = 350;
  let timer = 0;
  const wait = (ms) => new Promise((res) => (timer = setTimeout(res, ms)));

  async function run() {
    for (let i = 0; ; i = (i + 1) % bitmaps.length) {
      draw(bitmaps[i]);
      await wait(i === 0 ? HOLD_FIRST : HOLD);
      if (bitmaps.length > 1) {
        draw(null);
        await wait(DARK);
      }
    }
  }

  new ResizeObserver(size).observe(canvas);
  size();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || bitmaps.length === 1) draw(bitmaps[0]);
  else run();
})();
