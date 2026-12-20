// Dot-matrix station sign on the home page. Each message is drawn with a
// hand-made 5x7 dot font; the messages come from the sign's data-messages
// (set as `sign` in index.md). Each message holds, then the sign goes dark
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

  // Turn a message into columns of dots (each column is 7 booleans).
  function columns(text) {
    const cols = [];
    [...text].forEach((ch, i) => {
      const g = G[ch] || G[" "];
      if (i) cols.push(Array(7).fill(false));
      for (let x = 0; x < g[0].length; x++) cols.push(g.map((row) => row[x] === "#"));
    });
    return cols;
  }

  const bitmaps = messages.map(columns);
  const PAD_X = 3, PAD_Y = 2, ROWS = 7 + PAD_Y * 2;
  const COLS = Math.max(...bitmaps.map((b) => b.length)) + PAD_X * 2;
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

  function draw(bitmap) {
    current = bitmap;
    const css = getComputedStyle(sign);
    const on = css.getPropertyValue("--dot-on").trim() || "#ffae1a";
    const off = css.getPropertyValue("--dot-off").trim() || "#2a2013";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const start = bitmap ? Math.floor((COLS - bitmap.length) / 2) : 0;
    const r = pitch * 0.36;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? on : off;
      ctx.shadowColor = on;
      ctx.shadowBlur = pass ? pitch * 0.9 : 0;
      ctx.beginPath();
      for (let x = 0; x < COLS; x++) {
        const col = bitmap && bitmap[x - start];
        for (let y = 0; y < ROWS; y++) {
          const lit = !!(col && col[y - PAD_Y]);
          if (lit !== !!pass) continue;
          const cx = (x + 0.5) * pitch, cy = (y + 0.5) * pitch;
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
  }

  // Timeline: hold the name, go dark, hold the next message, repeat.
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
