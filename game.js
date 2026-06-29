/* มังกรไพ่นกกระจอก — Mahjong Thai · 1024 Ways
   Cascading (tumble) ways-slot with a growing Wild multiplier, scatter free
   spins and a Thai temple theme. Tiles are rendered entirely in CSS. */
"use strict";

const REELS = 5;
const ROWS = 4;
const BASE_BET = 20;
const FREE_SPIN_COUNT = 12;
const BIGWIN_THRESHOLD = 15;
const BUY_FEATURE_MULT = 100;

/* signature mechanic — the win multiplier climbs with every tumble in a spin.
   In free spins it climbs faster and higher. */
const MULT_STEPS_BASE = [1, 2, 3, 5];
const MULT_STEPS_FREE = [2, 4, 6, 10];

const WIN_FPS = 14;

/* big-win ladder — each tier swaps the hero glyph + colour theme */
const BIGWIN_TIERS = [
  { key: "big",   cls: "is-big",   title: "BIG WIN!",        mult: 15, hero: "🀄" },
  { key: "mega",  cls: "is-mega",  title: "MEGA WIN!",       mult: 40, hero: "🐉" },
  { key: "super", cls: "is-super", title: "SUPER MEGA WIN!", mult: 80, hero: "🛕" },
];
const BIGWIN_TIER_CLASSES = BIGWIN_TIERS.map((t) => t.cls);
const TOTALWIN_MIN_MULT = 5;

/* ---------- symbols ----------
   glyph = the mark drawn on the tile face; suit drives the colour.
   pay is indexed by reelCount (3..5).  Tiles are mahjong suits (low) and
   Thai/dragon premiums (high). */
const SYMBOLS = {
  bamboo:   { glyph: "🀐", label: "ไผ่",   suit: "green", tier: "low",  weight: 22, pay: [0,0,0, 2, 6, 18] },
  circle:   { glyph: "🀙", label: "วง",    suit: "blue",  tier: "low",  weight: 20, pay: [0,0,0, 3, 8, 22] },
  wan:      { glyph: "🀇", label: "อักษร", suit: "red",   tier: "low",  weight: 18, pay: [0,0,0, 4, 10, 25] },
  white:    { glyph: "🀆", label: "ขาว",   suit: "teal",  tier: "low",  weight: 16, pay: [0,0,0, 5, 12, 28] },
  green:    { glyph: "發", label: "เขียว", suit: "green", tier: "high", weight: 11, pay: [0,0,0, 8, 20, 50] },
  red:      { glyph: "中", label: "แดง",   suit: "red",   tier: "high", weight: 9,  pay: [0,0,0, 10, 25, 60] },
  elephant: { glyph: "🐘", label: "ช้าง",  suit: "gold",  tier: "high", weight: 7,  pay: [0,0,0, 12, 30, 80] },
  naga:     { glyph: "🐉", label: "นาค",   suit: "gold",  tier: "high", weight: 5,  pay: [0,0,0, 15, 40, 120] },
  wild:     { glyph: "百搭", label: "WILD", tier: "special", weight: 4, wild: true,    pay: [0,0,0,0,0,0] },
  scatter:  { glyph: "賞",   label: "ฆ้อง", tier: "special", weight: 3, scatter: true, pay: [0,0,0,0,0,0] },
};

const SYM_COLORS = {
  bamboo:   { ring: "#2fae72", glow: "rgba(47,174,114,.55)" },
  circle:   { ring: "#3a86d8", glow: "rgba(58,134,216,.55)" },
  wan:      { ring: "#d6263b", glow: "rgba(214,38,59,.55)" },
  white:    { ring: "#19b3ac", glow: "rgba(25,179,172,.55)" },
  green:    { ring: "#2fae72", glow: "rgba(47,174,114,.6)" },
  red:      { ring: "#ff5a52", glow: "rgba(255,90,82,.6)" },
  elephant: { ring: "#ffcf5a", glow: "rgba(255,207,90,.6)" },
  naga:     { ring: "#ffe27a", glow: "rgba(255,226,122,.6)" },
  wild:     { ring: "#ffcf4a", glow: "rgba(255,207,74,.65)" },
  scatter:  { ring: "#ff8a3a", glow: "rgba(255,138,58,.65)" },
};
function symColor(key) { return SYM_COLORS[key] || SYM_COLORS.naga; }

const PAYING_KEYS = Object.keys(SYMBOLS).filter((k) => !SYMBOLS[k].wild && !SYMBOLS[k].scatter);
const WEIGHT_POOL = [];
Object.keys(SYMBOLS).forEach((k) => {
  for (let i = 0; i < SYMBOLS[k].weight; i++) WEIGHT_POOL.push(k);
});

const BET_SIZES = [0.01, 0.02, 0.03, 0.05, 0.08, 0.1, 0.2, 0.3, 0.5, 0.8, 1, 2, 3];
const BET_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/* ---------- state ---------- */
let balance = window.ArcadeWallet ? ArcadeWallet.get() : 10000;
let betSizeIndex = 5;   // 0.1
let betLevelIndex = 5;  // -> 0.1 * 6 * 20 = 12.00
let draftSizeIndex = betSizeIndex;
let draftLevelIndex = betLevelIndex;
let spinning = false;
let turboMode = false;
let autoMode = false;
let autoSpinsRemaining = 0;
let selectedAutoCount = 10;
let freeSpinsRemaining = 0;
let lastWin = 0;
let freeSpinSessionWin = 0;
const winHistory = [];
let bgmEnabled = true;
let sfxEnabled = true;

/* ---------- dom ---------- */
const $ = (id) => document.getElementById(id);
const balanceEl = $("balance");
const betEl = $("bet");
const winEl = $("win-amount");
const tickerEl = $("ticker-text");
const spinBtn = $("spin-btn");
const turboBtn = $("turbo-btn");
const autoBtn = $("auto-btn");
const coinLayerEl = $("coin-layer");
const anticipationOverlayEl = $("anticipation-overlay");
const anticipationLabelEl = $("anticipation-label");
const multMeterEl = $("mult-meter");
const multMeterValueEl = $("mult-meter-value");

const reels = Array.from({ length: REELS }, (_, i) => {
  const el = $("reel" + i);
  return { el, strip: el.querySelector(".strip"), cells: [] };
});

const fmt = (n) => Math.round(n).toLocaleString("th-TH");
const fmt2 = (n) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const randSymbol = () => WEIGHT_POOL[Math.floor(Math.random() * WEIGHT_POOL.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function getBetAmount() {
  return Math.round(BET_SIZES[betSizeIndex] * BET_LEVELS[betLevelIndex] * BASE_BET * 100) / 100;
}
function draftBetAmount() {
  return Math.round(BET_SIZES[draftSizeIndex] * BET_LEVELS[draftLevelIndex] * BASE_BET * 100) / 100;
}
function coinValue() { return BET_SIZES[betSizeIndex]; }
function betLevel() { return BET_LEVELS[betLevelIndex]; }

/* ---------- audio ---------- */
let audioCtx = null;
let bgmTimer = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { audioCtx = null; }
  }
  if (audioCtx?.state === "suspended") audioCtx.resume();
}
function beep(freq, dur = 0.08, type = "sine", vol = 0.05) {
  if (!sfxEnabled || !audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + dur);
}
/* pentatonic loop — gives an oriental feel */
const BGM = [523, 587, 698, 784, 698, 587];
let bgmStep = 0;
function startBgm() {
  if (!bgmEnabled || !audioCtx || bgmTimer) return;
  bgmTimer = setInterval(() => {
    if (!bgmEnabled) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "triangle"; o.frequency.value = BGM[bgmStep++ % BGM.length];
    g.gain.setValueAtTime(0.014, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.42);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.42);
  }, 520);
}
function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }
function collectWhoosh() {
  const notes = [523, 659, 784, 988, 1175];
  notes.forEach((f, i) => setTimeout(() => beep(f, 0.06, "sine", 0.05), i * 55));
}

/* ---------- background decor ---------- */
function initBgSparkles() {
  const layer = $("bg-sparkles");
  if (layer) {
    for (let i = 0; i < 16; i++) {
      const s = document.createElement("span");
      s.className = "bg-sparkle";
      const size = 6 + Math.random() * 9;
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${4 + Math.random() * 90}%`;
      s.style.top = `${4 + Math.random() * 78}%`;
      s.style.setProperty("--spark-min", (0.1 + Math.random() * 0.1).toFixed(2));
      s.style.setProperty("--spark-max", (0.4 + Math.random() * 0.3).toFixed(2));
      s.style.setProperty("--spark-dur", `${2.4 + Math.random() * 2.6}s`);
      s.style.setProperty("--spark-delay", `${Math.random() * 3.5}s`);
      layer.appendChild(s);
    }
  }
  const lanterns = $("bg-lanterns");
  if (lanterns) {
    const spots = [[8, 16], [90, 14], [16, 60], [84, 64]];
    spots.forEach(([x, y], i) => {
      const l = document.createElement("span");
      l.className = "lantern";
      l.textContent = "🏮";
      l.style.left = `${x}%`;
      l.style.top = `${y}%`;
      l.style.setProperty("--sway", `${4 + i * 0.6}s`);
      l.style.animationDelay = `${i * 0.5}s`;
      lanterns.appendChild(l);
    });
  }
}

/* ---------- cells / tiles ---------- */
function applyCellClass(cell, key) {
  const sym = SYMBOLS[key];
  cell.className = "cell";
  if (sym.tier === "low") cell.classList.add("low-sym");
  else if (sym.tier === "high") cell.classList.add("high-sym");
  if (sym.wild || sym.scatter) cell.classList.add("special-sym");
  if (sym.suit) cell.dataset.suit = sym.suit; else delete cell.dataset.suit;
  cell.dataset.symbol = key;
}

function makeCell(symbolKey) {
  const cell = document.createElement("div");
  const wrap = document.createElement("div");
  wrap.className = "sym-wrap";
  const tile = document.createElement("div");
  tile.className = "tile";
  const glyph = document.createElement("span");
  glyph.className = "tile-glyph";
  const label = document.createElement("span");
  label.className = "tile-label";
  tile.appendChild(glyph);
  tile.appendChild(label);
  wrap.appendChild(tile);
  cell.appendChild(wrap);
  setCellFace(cell, symbolKey);
  return cell;
}

function setCellFace(cell, key) {
  const sym = SYMBOLS[key];
  applyCellClass(cell, key);
  const glyph = cell.querySelector(".tile-glyph");
  const label = cell.querySelector(".tile-label");
  if (glyph) glyph.textContent = sym.glyph;
  if (label) label.textContent = sym.label || "";
  /* size down multi-char glyphs (百搭) so they fit the tile */
  if (glyph) glyph.style.fontSize = sym.glyph.length > 1 ? "" : "";
  if (glyph && sym.glyph.length >= 2) glyph.classList.add("glyph-multi");
  else if (glyph) glyph.classList.remove("glyph-multi");
}

function setCellStatic(cell, key) {
  if (!cell || !SYMBOLS[key]) return;
  const wrap = cell.querySelector(".sym-wrap");
  if (wrap) wrap.getAnimations().forEach((a) => a.cancel());
  setCellFace(cell, key);
  cell.classList.remove("win-cell", "scatter-hit", "spin-blur", "collecting");
  cell.style.removeProperty("--ring-col");
  cell.style.removeProperty("--ring-glow");
  /* wild multiplier badge (only present during free-spin sticky-style display) */
  const badge = cell.querySelector(".tile-mult");
  if (badge) badge.remove();
}
function setCellIdle(cell, key) { setCellStatic(cell, key); }

function buildReels() {
  reels.forEach((r) => {
    r.strip.innerHTML = "";
    r.cells = [];
    for (let row = 0; row < ROWS; row++) {
      const cell = makeCell(randSymbol());
      r.strip.appendChild(cell);
      r.cells.push(cell);
    }
  });
}

function readGrid() {
  return reels.map((r) => r.cells.map((c) => c.dataset.symbol));
}

/* ---------- spin animation (vertical scroll) ---------- */
const SPIN_GAP = 6;       // matches .strip gap in CSS
const SPIN_FILLERS = 12;

function spinReel(reelIndex, finalCol, duration) {
  return new Promise((resolve) => {
    const r = reels[reelIndex];
    const reelEl = r.el;
    const reelH = reelEl.clientHeight || reelEl.getBoundingClientRect().height;
    const cellH = (reelH - SPIN_GAP * (ROWS - 1)) / ROWS;
    const rowH = cellH + SPIN_GAP;

    const overlay = document.createElement("div");
    overlay.className = "strip spin-strip";
    [...finalCol, ...Array.from({ length: SPIN_FILLERS }, () => randSymbol())]
      .forEach((sym) => {
        const c = makeCell(sym);
        c.style.flex = `0 0 ${cellH}px`;
        c.style.height = `${cellH}px`;
        overlay.appendChild(c);
      });
    reelEl.appendChild(overlay);
    r.strip.style.visibility = "hidden";

    const startY = -((SPIN_FILLERS - 1) * rowH);
    overlay.style.transform = `translateY(${startY}px)`;

    const anim = overlay.animate(
      [{ transform: `translateY(${startY}px)` }, { transform: "translateY(0px)" }],
      { duration, easing: "cubic-bezier(0.16, 0.7, 0.2, 1)", fill: "forwards" }
    );

    const finish = () => {
      finalCol.forEach((sym, row) => setCellIdle(r.cells[row], sym));
      r.strip.style.visibility = "";
      overlay.remove();
      beep(280 + reelIndex * 40, 0.05, "sine", 0.035);
      resolve();
    };
    anim.onfinish = finish;
    anim.oncancel = finish;
  });
}

/* ---------- 1024 ways evaluation ---------- */
function countOnReel(reelCol, sym) {
  let n = 0;
  for (let row = 0; row < ROWS; row++) {
    const s = reelCol[row];
    if (s === sym || SYMBOLS[s].wild) n++;
  }
  return n;
}

function evaluateWays(grid) {
  const wins = [];
  const coin = coinValue();
  const level = betLevel();
  for (const sym of PAYING_KEYS) {
    let reelCount = 0;
    let ways = 1;
    for (let r = 0; r < REELS; r++) {
      const cnt = countOnReel(grid[r], sym);
      if (cnt === 0) break;
      ways *= cnt;
      reelCount++;
    }
    if (reelCount >= 3) {
      const payVal = SYMBOLS[sym].pay[reelCount] || 0;
      const amount = Math.round(payVal * ways * coin * level * 100) / 100;
      if (amount > 0) wins.push({ symbol: sym, reelCount, ways, amount });
    }
  }
  return wins;
}

function countScatters(grid) {
  let n = 0;
  grid.forEach((col) => col.forEach((s) => { if (SYMBOLS[s].scatter) n++; }));
  return n;
}
function columnHasScatter(grid, col) {
  return grid[col].some((s) => SYMBOLS[s].scatter);
}

/* ---------- win fx ---------- */
function clearWinFx() {
  hideWinPopup();
  document.querySelectorAll(".cell").forEach((cell) => {
    cell.classList.remove("win-cell", "scatter-hit", "spin-blur", "collecting");
    cell.style.removeProperty("--ring-col");
    cell.style.removeProperty("--ring-glow");
  });
}

function markWinCells(grid, wins) {
  const marked = new Set();
  wins.forEach((w) => {
    for (let r = 0; r < w.reelCount; r++) {
      for (let row = 0; row < ROWS; row++) {
        const s = grid[r][row];
        if (s === w.symbol || SYMBOLS[s].wild) {
          const id = r + "-" + row;
          if (!marked.has(id)) {
            marked.add(id);
            const cell = reels[r].cells[row];
            const col = symColor(w.symbol);
            cell.style.setProperty("--ring-col", col.ring);
            cell.style.setProperty("--ring-glow", col.glow);
            cell.classList.add("win-cell");
          }
        }
      }
    }
  });
}

function markScatterCells(grid) {
  grid.forEach((col, c) => {
    col.forEach((s, row) => {
      if (SYMBOLS[s].scatter) reels[c].cells[row].classList.add("scatter-hit");
    });
  });
}

function winningPositions(grid, wins) {
  const set = new Set();
  wins.forEach((w) => {
    for (let r = 0; r < w.reelCount; r++) {
      for (let row = 0; row < ROWS; row++) {
        const s = grid[r][row];
        if (s === w.symbol || SYMBOLS[s].wild) set.add(r + "-" + row);
      }
    }
  });
  return set;
}

/* ---------- mult meter ---------- */
function showMultMeter(mult) {
  if (!multMeterEl) return;
  multMeterValueEl.textContent = "x" + mult;
  multMeterEl.classList.add("show");
  multMeterEl.classList.remove("bump");
  void multMeterEl.offsetWidth;
  multMeterEl.classList.add("bump");
}
function hideMultMeter() { if (multMeterEl) multMeterEl.classList.remove("show"); }

/* ---------- center win popup ---------- */
function showWinPopup(amount, ways, mult) {
  const el = $("win-popup");
  if (!el) return;
  $("win-popup-amount").textContent = fmt2(amount);
  $("win-popup-ways").textContent =
    `${ways} WAY${ways > 1 ? "S" : ""}${mult > 1 ? ` · x${mult}` : ""}`;
  el.classList.remove("hidden");
  void el.offsetWidth;
  el.classList.add("show");
}
function hideWinPopup() {
  const el = $("win-popup");
  if (!el) return;
  el.classList.remove("show");
  el.classList.add("hidden");
}

/* ---------- coins ---------- */
function burstCoins(count) {
  const rect = $("reels-frame").getBoundingClientRect();
  const gameRect = $("game").getBoundingClientRect();
  const cx = rect.left - gameRect.left + rect.width / 2;
  const cy = rect.top - gameRect.top + rect.height / 2;
  const icons = ["🪙", "🀄", "🧧", "💰", "🟡"];
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("div");
    coin.className = "coin";
    coin.textContent = icons[Math.floor(Math.random() * icons.length)];
    coin.style.left = cx + "px";
    coin.style.top = cy + "px";
    coinLayerEl.appendChild(coin);
    const ang = Math.random() * Math.PI * 2;
    const dist = 50 + Math.random() * 140;
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist - 70;
    coin.animate(
      [
        { transform: "translate(0,0) scale(0.4)", opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) scale(1.05)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx * 1.1}px,${dy + 200}px) scale(0.6)`, opacity: 0 },
      ],
      { duration: 850 + Math.random() * 450, easing: "cubic-bezier(0.2,0.7,0.4,1)" }
    ).onfinish = () => coin.remove();
  }
}

function flySpark(fromCell, symKey) {
  const gameRect = $("game").getBoundingClientRect();
  const cellRect = fromCell.getBoundingClientRect();
  const frameRect = $("reels-frame").getBoundingClientRect();
  const sx = cellRect.left - gameRect.left + cellRect.width / 2;
  const sy = cellRect.top - gameRect.top + cellRect.height / 2;
  const cx = frameRect.left - gameRect.left + frameRect.width / 2;
  const cy = frameRect.top - gameRect.top + frameRect.height / 2;
  const spark = document.createElement("div");
  spark.className = "collect-spark";
  spark.style.setProperty("--spark-col", symColor(symKey).ring);
  spark.style.left = sx + "px";
  spark.style.top = sy + "px";
  coinLayerEl.appendChild(spark);
  const cpx = (sx + cx) / 2 + (Math.random() * 40 - 20);
  const cpy = Math.min(sy, cy) - 40 - Math.random() * 30;
  const dur = (turboMode ? 280 : 420) + Math.random() * 120;
  spark.animate(
    [
      { transform: "translate(-50%,-50%) scale(0.6)", opacity: 0, offset: 0 },
      { transform: "translate(-50%,-50%) scale(1.3)", opacity: 1, offset: 0.15 },
      { transform: `translate(${cpx - sx - 8}px, ${cpy - sy - 8}px) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${cx - sx - 8}px, ${cy - sy - 8}px) scale(0.3)`, opacity: 0, offset: 1 },
    ],
    { duration: dur, easing: "cubic-bezier(0.5, 0, 0.5, 1)", fill: "forwards" }
  ).onfinish = () => spark.remove();
}

/* ---------- ticker ---------- */
function setTicker(text) {
  tickerEl.classList.remove("is-scrolling");
  tickerEl.style.removeProperty("--marquee-end");
  tickerEl.style.removeProperty("--marquee-duration");
  tickerEl.innerHTML = `<div class="ticker-track"><div class="ticker-content">${text}</div></div>`;
  const bar = $("ticker-bar");
  bar.classList.toggle("is-win", /WIN|ฟรีสปิน|ชนะ|x\d/i.test(text));
  bar.classList.toggle("is-scatter", /SCATTER|scatter/i.test(text) && !/WIN|ชนะ/i.test(text));
  requestAnimationFrame(() => {
    const track = tickerEl.querySelector(".ticker-track");
    const content = tickerEl.querySelector(".ticker-content");
    if (!track || !content || !bar) return;
    const avail = bar.clientWidth - 24;
    const contentW = content.scrollWidth;
    if (contentW <= avail) return;
    const clone = content.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
    const loopW = contentW + 56;
    track.style.setProperty("--marquee-end", `-${loopW}px`);
    track.style.setProperty("--marquee-duration", `${Math.max(6, loopW / 42)}s`);
    tickerEl.classList.add("is-scrolling");
  });
}
function resetTicker() {
  setTicker('เก็บ <span class="ticker-scatter">SCATTER</span> 3 ตัวขึ้นไป รับฟรีสปิน 12 ครั้ง · ตัวคูณสะสมต่อเนื่อง!');
}

/* ---------- HUD ---------- */
function updateHud() {
  balanceEl.textContent = fmt2(balance);
  betEl.textContent = fmt2(getBetAmount());
  winEl.textContent = fmt2(lastWin);
  winEl.closest(".data-win-wrap")?.classList.toggle("is-active", lastWin > 0);
  const walletBal = $("wallet-menu-balance");
  if (walletBal) walletBal.textContent = fmt2(balance);
  if (window.ArcadeWallet) ArcadeWallet.set(balance);
  updateBuyFeatureHud();
}
function updateFreeSpinHud() {
  const badge = $("freespin-badge");
  if (freeSpinsRemaining > 0) {
    badge.classList.remove("hidden");
    $("freespin-remaining").textContent = freeSpinsRemaining;
  } else {
    badge.classList.add("hidden");
  }
  updateBuyFeatureHud();
}

/* ---------- buy feature ---------- */
function buyFeatureCost() { return Math.round(getBetAmount() * BUY_FEATURE_MULT * 100) / 100; }
function updateBuyFeatureHud() {
  const costEl = $("buy-feature-cost");
  if (costEl) costEl.textContent = "฿" + fmt2(buyFeatureCost());
  const btn = $("buy-feature-btn");
  if (btn) btn.disabled = spinning || freeSpinsRemaining > 0;
}
function openBuyFeature() {
  if (spinning || freeSpinsRemaining > 0) return;
  $("bf-count").textContent = FREE_SPIN_COUNT;
  $("bf-cost").textContent = "฿" + fmt2(buyFeatureCost());
  $("buyfeature-overlay").classList.remove("hidden");
}
function closeBuyFeature() { $("buyfeature-overlay").classList.add("hidden"); }
async function confirmBuyFeature() {
  if (spinning || freeSpinsRemaining > 0) return;
  const cost = buyFeatureCost();
  if (balance < cost) {
    setTicker("เครดิตไม่พอสำหรับซื้อฟีเจอร์!");
    closeBuyFeature();
    return;
  }
  balance -= cost;
  freeSpinSessionWin = 0;
  freeSpinsRemaining += FREE_SPIN_COUNT;
  updateHud();
  updateFreeSpinHud();
  closeBuyFeature();
  ensureAudio();
  beep(523, 0.08); setTimeout(() => beep(784, 0.1), 100);
  await showFreeSpinAward(FREE_SPIN_COUNT);
  setTicker(`ซื้อฟรีสปิน! ได้ <b>${freeSpinsRemaining}</b> ครั้ง`);
  spin();
}

/* ---------- spin ---------- */
async function spin() {
  if (spinning) return;
  const bet = getBetAmount();
  const usingFreeSpin = freeSpinsRemaining > 0;

  if (autoMode && !usingFreeSpin && autoSpinsRemaining <= 0) { stopAutoSpin(); return; }

  if (!usingFreeSpin && balance < bet) {
    if (window.ArcadeWallet) { ArcadeWallet.grantFreeTopUp(); balance = ArcadeWallet.get(); }
    else balance += 10000;
    setTicker(`เครดิตหมด! เติมฟรี +${fmt(10000)}`);
    updateHud();
    return;
  }

  spinning = true;
  lastWin = 0;
  updateHud();
  spinBtn.disabled = spinning && !autoMode;
  spinBtn.classList.add("spinning");
  clearWinFx();
  hideMultMeter();
  resetTicker();
  ensureAudio();

  if (usingFreeSpin) {
    freeSpinsRemaining--;
    updateFreeSpinHud();
    setTicker(`FREE SPIN — เหลือ <b>${freeSpinsRemaining}</b> ครั้ง`);
  } else {
    balance -= bet;
  }
  updateHud();
  beep(523, 0.07, "square", 0.04);

  const result = Array.from({ length: REELS }, () =>
    Array.from({ length: ROWS }, () => randSymbol())
  );

  const spinDur = turboMode ? 520 : 850;
  const stopGap = turboMode ? 90 : 150;
  const tease = [0, 1, 2, 3].every((c) => columnHasScatter(result, c));

  const spins = [];
  for (let i = 0; i < REELS - 1; i++) spins.push(spinReel(i, result[i], spinDur + i * stopGap));

  if (tease) {
    Promise.all(spins).then(() => {
      anticipationOverlayEl.classList.remove("hidden");
      anticipationLabelEl.classList.remove("hidden");
      for (let c = 0; c < 4; c++) {
        result[c].forEach((s, row) => {
          if (SYMBOLS[s].scatter) reels[c].cells[row].classList.add("scatter-hit");
        });
      }
      beep(660, 0.18, "sine", 0.05);
      setTimeout(() => beep(880, 0.18, "sine", 0.05), 280);
      setTicker('<span class="ticker-scatter">SCATTER</span> ลุ้นรีลสุดท้าย!');
    });
    spins.push(spinReel(4, result[4], turboMode ? 1400 : 2400));
  } else {
    spins.push(spinReel(4, result[4], spinDur + 4 * stopGap));
  }

  await Promise.all(spins);
  anticipationOverlayEl.classList.add("hidden");
  anticipationLabelEl.classList.add("hidden");

  const { totalWin, finalGrid, topSym } = await runTumble(result, bet, usingFreeSpin);
  const scatterN = countScatters(finalGrid);

  if (totalWin === 0 && scatterN < 3) {
    setTicker(scatterN >= 2 ? "เกือบได้ SCATTER!" : "ลองอีกครั้ง!");
  }

  if (totalWin >= bet * BIGWIN_THRESHOLD) {
    await showBigWin(totalWin, topSym || PAYING_KEYS[0]);
  } else if (totalWin >= bet * TOTALWIN_MIN_MULT) {
    await showTotalWin(totalWin);
  }

  if (scatterN >= 3) {
    markScatterCells(finalGrid);
    if (!usingFreeSpin) freeSpinSessionWin = 0;
    await showFreeSpinAward(FREE_SPIN_COUNT);
    freeSpinsRemaining += FREE_SPIN_COUNT;
    updateFreeSpinHud();
    setTicker(`ได้ฟรีสปิน! เหลือ <b>${freeSpinsRemaining}</b> ครั้ง`);
  } else if (usingFreeSpin && freeSpinsRemaining === 0) {
    await showFreeSpinSummary(freeSpinSessionWin);
    freeSpinSessionWin = 0;
    resetTicker();
  }

  spinning = false;
  spinBtn.disabled = false;
  spinBtn.classList.remove("spinning");
  updateBuyFeatureHud();

  if (freeSpinsRemaining > 0) {
    setTimeout(spin, turboMode ? 400 : 900);
  } else if (autoMode) {
    if (!usingFreeSpin) { autoSpinsRemaining--; updateAutoHud(); }
    if (autoSpinsRemaining > 0 && balance >= getBetAmount()) setTimeout(spin, turboMode ? 320 : 650);
    else stopAutoSpin();
  }
}

/* ---------- tumble / cascade ---------- */
function planTumble(grid, collected) {
  return grid.map((col, r) => {
    const survivors = [];
    for (let row = 0; row < ROWS; row++) {
      if (!collected.has(r + "-" + row)) survivors.push({ sym: col[row], from: row });
    }
    const needed = ROWS - survivors.length;
    const plan = [];
    for (let i = 0; i < needed; i++) plan.push({ sym: randSymbol(), from: i - needed });
    survivors.forEach((s) => plan.push(s));
    return plan;
  });
}

async function collectCells(collected) {
  const entries = [...collected].map((id) => {
    const [r, row] = id.split("-").map(Number);
    return { cell: reels[r].cells[row], sym: reels[r].cells[row].dataset.symbol };
  });
  entries.forEach(({ cell, sym }) => {
    cell.classList.remove("win-cell");
    const col = symColor(sym);
    cell.style.setProperty("--ring-col", col.ring);
    cell.style.setProperty("--ring-glow", col.glow);
    cell.classList.add("collecting");
  });
  collectWhoosh();
  entries.forEach(({ cell, sym }, i) => {
    setTimeout(() => flySpark(cell, sym), (turboMode ? 90 : 150) + i * 25);
  });
  await wait(turboMode ? 300 : 520);
  entries.forEach(({ cell }) => cell.classList.remove("collecting"));
}

async function dropColumns(plan) {
  let maxDur = 0;
  for (let r = 0; r < REELS; r++) {
    plan[r].forEach((cellPlan, row) => {
      const cell = reels[r].cells[row];
      setCellStatic(cell, cellPlan.sym);
      const dist = row - cellPlan.from;
      if (dist <= 0) return;
      const wrap = cell.querySelector(".sym-wrap");
      if (!wrap) return;
      const isNew = cellPlan.from < 0;
      const dur = (turboMode ? 210 : 320) + dist * (turboMode ? 26 : 46);
      maxDur = Math.max(maxDur, dur);
      wrap.animate(
        [
          { transform: `translateY(${-dist * 112}%)`, opacity: isNew ? 0.2 : 1, offset: 0 },
          { transform: "translateY(0)", opacity: 1, offset: 1 },
        ],
        { duration: dur, easing: "cubic-bezier(0.3, 0.5, 0.2, 1.05)", fill: "none" }
      );
    });
  }
  await wait(maxDur + (turboMode ? 30 : 60));
}

async function runTumble(grid, bet, isFreeSpin) {
  let totalWin = 0;
  let topSym = null;
  let topAmt = 0;
  let cascade = 0;
  const steps = isFreeSpin ? MULT_STEPS_FREE : MULT_STEPS_BASE;

  while (true) {
    const wins = evaluateWays(grid);
    if (wins.length === 0) break;

    const mult = steps[Math.min(cascade, steps.length - 1)];
    cascade++;

    const rawWin = wins.reduce((s, w) => s + w.amount, 0);
    const stepWin = Math.round(rawWin * mult * 100) / 100;
    totalWin += stepWin;
    wins.forEach((w) => { if (w.amount > topAmt) { topAmt = w.amount; topSym = w.symbol; } });

    markWinCells(grid, wins);
    if (mult > 1) showMultMeter(mult); else hideMultMeter();

    const waysTotal = wins.reduce((s, w) => s + w.ways, 0);
    const label = cascade > 1 ? "TUMBLE" : "WIN";
    const chain = mult > 1 ? ` · <b>x${mult}</b>` : "";
    setTicker(`<span class="ticker-win-label">${label}</span> <span class="ticker-win-amt">฿${fmt2(totalWin)}</span><span class="ticker-meta"> · ${waysTotal} ways${chain}</span>`);

    showWinPopup(stepWin, waysTotal, mult);

    balance += stepWin;
    if (isFreeSpin) freeSpinSessionWin += stepWin;
    updateHud();

    beep(523 + cascade * 36, 0.09);
    setTimeout(() => beep(659 + cascade * 36, 0.09), 90);
    setTimeout(() => beep(784 + cascade * 36, 0.12), 180);
    burstCoins(Math.min(50, 10 + Math.floor(stepWin / Math.max(1, bet)) * 3));

    await wait(turboMode ? 340 : 680);

    hideWinPopup();
    const collected = winningPositions(grid, wins);
    await collectCells(collected);

    const plan = planTumble(grid, collected);
    await dropColumns(plan);
    grid = plan.map((col) => col.map((c) => c.sym));

    await wait(turboMode ? 80 : 160);
  }

  hideMultMeter();
  if (totalWin > 0) {
    lastWin = totalWin;
    winHistory.unshift({
      amount: totalWin,
      label: new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    });
    if (winHistory.length > 20) winHistory.pop();
  }
  return { totalWin, finalGrid: grid, topSym };
}

/* ---------- total win ---------- */
function showTotalWin(total) {
  return new Promise((resolve) => {
    const overlay = $("totalwin-overlay");
    const amountEl = $("totalwin-amount");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    const start = performance.now();
    (function tick(now) {
      const t = Math.min((now - start) / 900, 1);
      amountEl.textContent = "฿" + fmt2(total * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
      else amountEl.textContent = "฿" + fmt2(total);
    })(start);
    burstCoins(34);
    beep(523, 0.09);
    setTimeout(() => beep(659, 0.09), 90);
    setTimeout(() => beep(784, 0.12), 190);
    let closed = false;
    const done = () => {
      if (closed) return; closed = true;
      overlay.classList.add("hidden"); overlay.setAttribute("aria-hidden", "true");
      resolve();
    };
    setTimeout(done, 1900);
    overlay.addEventListener("pointerdown", done, { once: true });
  });
}

function showBigWin(total, symKey) {
  return new Promise((resolve) => {
    const overlay = $("bigwin-overlay");
    const heroEl = $("bigwin-hero");
    const amountEl = $("bigwin-amount");
    const titleEl = $("bigwin-title");
    const bet = getBetAmount();
    const reached = BIGWIN_TIERS.filter((t) => total >= bet * t.mult);
    const tiers = reached.length ? reached : [BIGWIN_TIERS[0]];

    let curIdx = -1;
    const applyTier = (i) => {
      const tier = tiers[i];
      curIdx = i;
      overlay.classList.remove(...BIGWIN_TIER_CLASSES);
      overlay.classList.add(tier.cls);
      titleEl.textContent = tier.title;
      heroEl.textContent = tier.hero;
      titleEl.classList.remove("tier-pop");
      void titleEl.offsetWidth;
      titleEl.classList.add("tier-pop");
      spawnSparksInto("bigwin-sparks", 22);
      const base = 523 + i * 130;
      beep(base, 0.1);
      setTimeout(() => beep(base * 1.26, 0.12), 110);
      setTimeout(() => beep(base * 1.5, 0.16), 230);
      burstCoins(40 + i * 25);
    };

    applyTier(0);
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");

    const dur = 1100 + tiers.length * 750;
    const start = performance.now();
    (function tick(now) {
      const t = Math.min((now - start) / dur, 1);
      const val = total * (1 - Math.pow(1 - t, 3));
      amountEl.textContent = fmt2(val);
      let want = 0;
      for (let i = 0; i < tiers.length; i++) if (val >= bet * tiers[i].mult * 0.98) want = i;
      if (want > curIdx) applyTier(want);
      if (t < 1) requestAnimationFrame(tick);
      else amountEl.textContent = fmt2(total);
    })(start);

    setTimeout(() => {
      overlay.classList.add("hidden");
      overlay.setAttribute("aria-hidden", "true");
      overlay.classList.remove(...BIGWIN_TIER_CLASSES);
      $("bigwin-sparks").innerHTML = "";
      resolve();
    }, dur + 1500);
  });
}

function spawnSparksInto(layerId, count) {
  const layer = $(layerId);
  if (!layer) return;
  layer.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const spark = document.createElement("span");
    spark.className = "bigwin-spark";
    const size = 8 + Math.random() * 18;
    spark.style.width = spark.style.height = `${size}px`;
    spark.style.left = `${4 + Math.random() * 90}%`;
    spark.style.top = `${6 + Math.random() * 80}%`;
    spark.style.opacity = `${0.3 + Math.random() * 0.5}`;
    spark.style.animationDelay = `${(Math.random() * 2).toFixed(2)}s`;
    layer.appendChild(spark);
  }
}

function showFreeSpinAward(count) {
  return new Promise((resolve) => {
    const overlay = $("freespin-overlay");
    const countEl = $("freespin-count");
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    spawnSparksInto("fsx-sparks", 20);
    countEl.textContent = "0";
    const start = performance.now();
    (function up(now) {
      const t = Math.min((now - start) / 800, 1);
      countEl.textContent = Math.round(count * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(up); else countEl.textContent = count;
    })(start);
    burstCoins(60);
    beep(523, 0.1); setTimeout(() => beep(784, 0.14), 120); setTimeout(() => beep(988, 0.2), 280);
    let closed = false;
    const done = () => {
      if (closed) return; closed = true;
      overlay.classList.add("hidden"); overlay.setAttribute("aria-hidden", "true");
      $("fsx-sparks").innerHTML = "";
      resolve();
    };
    setTimeout(done, 3000);
    overlay.addEventListener("pointerdown", done, { once: true });
  });
}

function showFreeSpinSummary(total) {
  return new Promise((resolve) => {
    const overlay = $("freespin-summary-overlay");
    const amountEl = $("freespin-summary-amount");
    const countEl = $("fss-count");
    if (countEl) countEl.textContent = FREE_SPIN_COUNT;
    overlay.classList.remove("hidden");
    overlay.setAttribute("aria-hidden", "false");
    spawnSparksInto("fss-sparks", 22);
    amountEl.textContent = "฿0";
    const start = performance.now();
    (function up(now) {
      const t = Math.min((now - start) / 1500, 1);
      amountEl.textContent = "฿" + fmt2(total * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(up); else amountEl.textContent = "฿" + fmt2(total);
    })(start);
    burstCoins(Math.min(80, 25 + Math.floor(total / 50)));
    beep(523, 0.1); setTimeout(() => beep(659, 0.1), 110);
    setTimeout(() => beep(784, 0.14), 230); setTimeout(() => beep(988, 0.2), 360);
    let closed = false;
    const done = () => {
      if (closed) return; closed = true;
      overlay.classList.add("hidden"); overlay.setAttribute("aria-hidden", "true");
      $("fss-sparks").innerHTML = "";
      resolve();
    };
    setTimeout(done, 4200);
    overlay.addEventListener("pointerdown", done, { once: true });
  });
}

/* ---------- auto spin ---------- */
function updateAutoHud() {
  const countEl = $("auto-count");
  if (autoMode && autoSpinsRemaining > 0) {
    spinBtn.classList.add("is-auto-active");
    spinBtn.title = "หยุด Auto Spin";
    countEl.textContent = String(autoSpinsRemaining);
    countEl.classList.toggle("is-long", autoSpinsRemaining >= 100);
    countEl.classList.remove("hidden");
  } else {
    spinBtn.classList.remove("is-auto-active");
    spinBtn.title = "หมุน";
    countEl.classList.add("hidden");
  }
}
function stopAutoSpin() { autoMode = false; autoSpinsRemaining = 0; updateAutoHud(); }
function openAutoSpinSheet() {
  if (spinning || freeSpinsRemaining > 0) return;
  $("auto-sheet-balance").textContent = fmt2(balance);
  $("auto-sheet-bet").textContent = fmt2(getBetAmount());
  $("auto-spin-overlay").classList.remove("hidden");
}
function closeAutoSpinSheet() { $("auto-spin-overlay").classList.add("hidden"); }
function startAutoSpin(count) {
  selectedAutoCount = count;
  autoSpinsRemaining = count;
  autoMode = true;
  updateAutoHud();
  closeAutoSpinSheet();
  beep(880, 0.05);
  if (!spinning && freeSpinsRemaining === 0) spin();
}

/* ---------- controls ---------- */
spinBtn.addEventListener("click", () => {
  ensureAudio();
  if (autoMode) { stopAutoSpin(); beep(440, 0.05); return; }
  if (!spinning && freeSpinsRemaining === 0) spin();
});
turboBtn.addEventListener("click", () => {
  turboMode = !turboMode;
  turboBtn.classList.toggle("active", turboMode);
  beep(turboMode ? 880 : 440, 0.05);
});
autoBtn.addEventListener("click", () => {
  ensureAudio();
  if (autoMode) { stopAutoSpin(); beep(440, 0.05); return; }
  openAutoSpinSheet();
});
$("auto-spin-close").addEventListener("click", closeAutoSpinSheet);
$("auto-spin-backdrop").addEventListener("click", closeAutoSpinSheet);
$("auto-spin-start").addEventListener("click", () => startAutoSpin(selectedAutoCount));
document.querySelectorAll(".auto-opt").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".auto-opt").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedAutoCount = Number(btn.dataset.count);
    beep(660, 0.03);
  });
});
$("bet-up").addEventListener("click", () => { if (!spinning && !freeSpinsRemaining) stepBet(1); });
$("bet-down").addEventListener("click", () => { if (!spinning && !freeSpinsRemaining) stepBet(-1); });
$("buy-feature-btn").addEventListener("click", openBuyFeature);
$("buyfeature-close").addEventListener("click", closeBuyFeature);
$("buyfeature-backdrop").addEventListener("click", closeBuyFeature);
$("buyfeature-confirm").addEventListener("click", confirmBuyFeature);

function stepBet(dir) {
  let total = betLevelIndex + dir;
  if (total >= 0 && total < BET_LEVELS.length) betLevelIndex = total;
  else if (dir > 0 && betSizeIndex < BET_SIZES.length - 1) { betSizeIndex++; betLevelIndex = 0; }
  else if (dir < 0 && betSizeIndex > 0) { betSizeIndex--; betLevelIndex = BET_LEVELS.length - 1; }
  draftSizeIndex = betSizeIndex; draftLevelIndex = betLevelIndex;
  updateHud();
  beep(dir > 0 ? 660 : 440, 0.04);
}

/* ---------- wallet menu / settings ---------- */
function updateWalletSoundBtn() {
  const btn = $("wallet-sound-btn");
  if (btn) btn.classList.toggle("is-muted", !sfxEnabled && !bgmEnabled);
}
function openWalletMenu() {
  if (spinning) return;
  $("wallet-menu-balance").textContent = fmt2(balance);
  updateWalletSoundBtn();
  $("wallet-menu-overlay").classList.remove("hidden");
  $("wallet-menu-overlay").setAttribute("aria-hidden", "false");
}
function closeWalletMenu() {
  $("wallet-menu-overlay").classList.add("hidden");
  $("wallet-menu-overlay").setAttribute("aria-hidden", "true");
}
function renderWinHistory() {
  const list = $("history-list");
  if (!list) return;
  list.innerHTML = winHistory.length
    ? winHistory.map((h) => `<div class="history-row"><span>${h.label}</span><b>฿${fmt2(h.amount)}</b></div>`).join("")
    : `<p style="text-align:center;color:#ffcaa0;">ยังไม่มีประวัติ</p>`;
}

$("balance-pill").addEventListener("click", () => openWalletMenu());
$("balance-pill").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openWalletMenu(); }
});
$("menu-btn").addEventListener("click", (e) => { e.stopPropagation(); openWalletMenu(); });
$("wallet-menu-close").addEventListener("click", closeWalletMenu);
$("wallet-menu-backdrop").addEventListener("click", closeWalletMenu);

$("wallet-sound-btn").addEventListener("click", () => {
  const on = !sfxEnabled;
  sfxEnabled = on; bgmEnabled = on;
  const bgmToggle = $("toggle-bgm"); const sfxToggle = $("toggle-sfx");
  if (bgmToggle) { bgmToggle.classList.toggle("on", bgmEnabled); bgmToggle.querySelector(".toggle-txt").textContent = bgmEnabled ? "ON" : "OFF"; }
  if (sfxToggle) { sfxToggle.classList.toggle("on", sfxEnabled); sfxToggle.querySelector(".toggle-txt").textContent = sfxEnabled ? "ON" : "OFF"; }
  if (bgmEnabled) { ensureAudio(); startBgm(); } else stopBgm();
  updateWalletSoundBtn();
  beep(on ? 660 : 440, 0.05);
});
$("wallet-rules-btn").addEventListener("click", () => {
  closeWalletMenu();
  $("rules-overlay").classList.remove("hidden");
  $("rules-overlay").setAttribute("aria-hidden", "false");
});
$("rules-close").addEventListener("click", () => { $("rules-overlay").classList.add("hidden"); $("rules-overlay").setAttribute("aria-hidden", "true"); });
$("rules-backdrop").addEventListener("click", () => { $("rules-overlay").classList.add("hidden"); $("rules-overlay").setAttribute("aria-hidden", "true"); });
$("wallet-history-btn").addEventListener("click", () => {
  closeWalletMenu(); renderWinHistory();
  $("history-overlay").classList.remove("hidden");
  $("history-overlay").setAttribute("aria-hidden", "false");
});
$("history-close").addEventListener("click", () => { $("history-overlay").classList.add("hidden"); $("history-overlay").setAttribute("aria-hidden", "true"); });
$("history-backdrop").addEventListener("click", () => { $("history-overlay").classList.add("hidden"); $("history-overlay").setAttribute("aria-hidden", "true"); });
$("wallet-quit-btn").addEventListener("click", () => {
  closeWalletMenu();
  if (window.history.length > 1) window.history.back();
  else window.location.href = "../";
});
$("settings-close").addEventListener("click", () => $("settings-overlay").classList.add("hidden"));
$("toggle-bgm").addEventListener("click", () => {
  bgmEnabled = !bgmEnabled;
  $("toggle-bgm").classList.toggle("on", bgmEnabled);
  $("toggle-bgm").querySelector(".toggle-txt").textContent = bgmEnabled ? "ON" : "OFF";
  if (bgmEnabled) { ensureAudio(); startBgm(); } else stopBgm();
});
$("toggle-sfx").addEventListener("click", () => {
  sfxEnabled = !sfxEnabled;
  $("toggle-sfx").classList.toggle("on", sfxEnabled);
  $("toggle-sfx").querySelector(".toggle-txt").textContent = sfxEnabled ? "ON" : "OFF";
});

/* ---------- paytable ---------- */
const PAYTABLE_GRID = [
  "naga", "elephant", "red", "green",
  "white", "wan", "circle", "bamboo",
  "wild", "scatter",
];
function paytableTileHtml(key) {
  const cell = makeCell(key);
  return `<div class="paytable-sym-wrap">${cell.outerHTML}</div>`;
}
function paytableItemHtml(key) {
  const s = SYMBOLS[key];
  if (!s) return "";
  const sym = paytableTileHtml(key);
  if (s.wild) {
    return `<div class="paytable-item paytable-item-special">${sym}<div class="paytable-pays"><div class="paytable-info">Wild · แทนทุกตัว</div><div class="paytable-info-sub">x2 → x10 ตอน Tumble</div></div></div>`;
  }
  if (s.scatter) {
    return `<div class="paytable-item paytable-item-special">${sym}<div class="paytable-pays"><div class="paytable-info">Scatter</div><div class="paytable-info-sub">3+ = ฟรีสปิน 12</div></div></div>`;
  }
  return `<div class="paytable-item">${sym}<div class="paytable-pays">
    <div class="paytable-pay-row"><span class="paytable-count">5</span><span class="paytable-val">${s.pay[5]}</span></div>
    <div class="paytable-pay-row"><span class="paytable-count">4</span><span class="paytable-val">${s.pay[4]}</span></div>
    <div class="paytable-pay-row"><span class="paytable-count">3</span><span class="paytable-val">${s.pay[3]}</span></div>
  </div></div>`;
}
function buildPaytable() { $("paytable-grid").innerHTML = PAYTABLE_GRID.map(paytableItemHtml).join(""); }
function openPaytable() { $("paytable-overlay").classList.remove("hidden"); $("paytable-overlay").setAttribute("aria-hidden", "false"); }
function closePaytable() { $("paytable-overlay").classList.add("hidden"); $("paytable-overlay").setAttribute("aria-hidden", "true"); }
$("paytable-btn").addEventListener("click", () => { $("settings-overlay").classList.add("hidden"); openPaytable(); });
$("wallet-paytable-btn").addEventListener("click", () => { closeWalletMenu(); openPaytable(); });
$("paytable-close").addEventListener("click", closePaytable);
$("paytable-backdrop").addEventListener("click", closePaytable);

/* ---------- bet sheet ---------- */
const betSizeScroll = $("bet-size-scroll");
const betLevelScroll = $("bet-level-scroll");
function buildBetPickers() {
  betSizeScroll.innerHTML = BET_SIZES.map((v) => `<div class="pick-item">${v.toFixed(2)}</div>`).join("");
  betLevelScroll.innerHTML = BET_LEVELS.map((v) => `<div class="pick-item">${v}</div>`).join("");
  $("bet-base-scroll").innerHTML = `<div class="pick-item active">${BASE_BET}</div>`;
}
function renderBetPickers() {
  const H = 40;
  betSizeScroll.style.transform = `translateY(${(1 - draftSizeIndex) * H}px)`;
  betLevelScroll.style.transform = `translateY(${(1 - draftLevelIndex) * H}px)`;
  [...betSizeScroll.children].forEach((c, i) => c.classList.toggle("active", i === draftSizeIndex));
  [...betLevelScroll.children].forEach((c, i) => c.classList.toggle("active", i === draftLevelIndex));
  $("bet-amount-scroll").innerHTML = `<div class="pick-item active">${draftBetAmount().toFixed(2)}</div>`;
  $("bet-amount-scroll").style.transform = "translateY(80px)";
  $("bet-base-scroll").style.transform = "translateY(80px)";
  $("bet-sheet-bet").textContent = draftBetAmount().toFixed(2);
  $("bet-sheet-balance").textContent = fmt2(balance);
}
function openBetSheet() {
  if (spinning || freeSpinsRemaining) return;
  draftSizeIndex = betSizeIndex; draftLevelIndex = betLevelIndex;
  renderBetPickers();
  $("bet-options-overlay").classList.remove("hidden");
}
function closeBetSheet() { $("bet-options-overlay").classList.add("hidden"); }
$("bet-info-btn").addEventListener("click", openBetSheet);
$("bet-options-close").addEventListener("click", closeBetSheet);
$("bet-options-backdrop").addEventListener("click", closeBetSheet);
$("bet-confirm-btn").addEventListener("click", () => {
  betSizeIndex = draftSizeIndex; betLevelIndex = draftLevelIndex;
  updateHud(); closeBetSheet(); beep(784, 0.07);
});
$("bet-max-btn").addEventListener("click", () => {
  draftSizeIndex = BET_SIZES.length - 1; draftLevelIndex = BET_LEVELS.length - 1;
  renderBetPickers(); beep(880, 0.07);
});
function wirePicker(colEl, getIdx, setIdx, max) {
  colEl.addEventListener("click", (e) => {
    const rect = colEl.getBoundingClientRect();
    const dir = e.clientY - rect.top < rect.height / 2 ? -1 : 1;
    let idx = getIdx() + dir;
    if (idx < 0) idx = 0; if (idx > max) idx = max;
    setIdx(idx); renderBetPickers(); beep(dir > 0 ? 660 : 440, 0.04);
  });
}
wirePicker($("bet-size-col"), () => draftSizeIndex, (v) => draftSizeIndex = v, BET_SIZES.length - 1);
wirePicker($("bet-level-col"), () => draftLevelIndex, (v) => draftLevelIndex = v, BET_LEVELS.length - 1);

/* ---------- wallet sync ---------- */
if (window.ArcadeWallet) {
  ArcadeWallet.onChange((b) => { if (!spinning) { balance = b; updateHud(); } });
}

/* ---------- init ---------- */
function init() {
  initBgSparkles();
  resetTicker();
  buildReels();
  buildPaytable();
  buildBetPickers();
  updateHud();
  updateFreeSpinHud();
}
document.addEventListener("pointerdown", () => { ensureAudio(); if (bgmEnabled) startBgm(); }, { once: true });
init();
