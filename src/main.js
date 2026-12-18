// Giao diện, animation và vòng chơi. Luật chơi nằm trong core.js.
import { parseLevel, freeCats, pathToExit, trayInsertIndex, analyze, leanSolve } from "./core.js";
import { meta, saveMeta, resetMeta, vibrate, infiniteLeft, recordWin, recordLoss } from "./meta.js";
import { initPages } from "./pages.js";

const $ = (s) => document.querySelector(s);
const STORE_KEY = "meo-ve-o.progress";
const SOUND_KEY = "meo-ve-o.sound";
const LIVES_KEY = "meo-ve-o.lives";
const MAX_LIVES = 5;               // số tim tối đa
const LIFE_REGEN_MS = 5 * 60_000;  // hồi 1 tim mỗi 5 phút
// Lượt booster miễn phí mỗi lần chơi màn; hết thì dùng đồ trong túi (mua ở cửa hàng)
const FREE_BOOSTERS = { undo: 3, shuffle: 1, slot: 1, magnet: 1, hint: 3 };
const BOOSTER_NAMES = { undo: "Hoàn tác", shuffle: "Xáo trộn", slot: "Thêm ô", magnet: "Nam châm", hint: "Gợi ý" };
const STEP_MS = 55;          // thời gian mèo đi 1 ô
const FLY_MS = 320;          // thời gian bay từ cửa lên hàng đệm

// Màu dự phòng khi thiếu ảnh mèo (thêm giống mèo mới chỉ cần thả ảnh vào assets/cats/<tên>-awake.webp / -asleep.webp)
const FALLBACK = { orange: "#f39c3d", white: "#f4efe6", black: "#3b3b45", calico: "#e9a15a", siamese: "#d9c3a5",
  gray: "#7e848c", bluegray: "#9aa4b5", cream: "#f2c38b", fluffy: "#b6b6bd" };

const ui = {
  house: document.querySelector("#tray-house"),
  wrap: $("#board-wrap"), board: $("#board"), tray: $("#tray"), slots: $("#tray .slots"),
  trayCats: $("#tray .tray-cats"), fx: $("#fx"), title: $("#level-title"), hint: $("#level-hint"),
  overlay: $("#overlay"), panel: $("#panel"), toast: $("#toast"),
  soundIco: $("#sound-ico"),
};

let levels = [];
let cur = 0;
let L = null;        // màn đang chơi (đã parse)
let S = null;        // trạng thái lượt chơi
let cs = 48;         // kích thước 1 ô (px)
let catEls = [];     // phần tử mèo trên bàn, theo id
let trayEls = new Map(); // uid -> phần tử mèo trên hàng đệm
let slotEls = [];
let freeSet = new Set();
let progress = loadProgress();
let soundOn = localStorage.getItem(SOUND_KEY) !== "off";

/* ================= tải màn ================= */

async function loadLevels() {
  const index = await fetchJson("levels/index.json");
  levels = await Promise.all(index.levels.map(async (f) => parseLevel(await fetchJson("levels/" + f), f)));
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function loadProgress() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveProgress() { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); }

/* ================= vòng chơi ================= */

function startLevel(i) {
  if (lives().n <= 0 && !infiniteLeft()) return showNoLives();
  cur = Math.max(0, Math.min(levels.length - 1, i));
  // bản sao để Xáo trộn / Thêm ô không làm hỏng dữ liệu màn gốc
  L = { ...levels[cur], cats: levels[cur].cats.map((c) => ({ ...c })) };
  S = {
    removed: new Uint8Array(L.cats.length),
    tray: [],          // [{uid, id, color, arrived}]
    inFlight: 0,
    over: false,
    history: [],
    free: { ...FREE_BOOSTERS },
    extraSlot: false,
    uid: 0,
    hintCat: -1,
    queue: [],         // lượt bấm chờ khi hàng đang đầy nhưng sắp có bộ 3
    tut: L.tutorial.length ? 0 : -1, // bước hướng dẫn hiện tại (-1 = không có / đã xong)
    tutTarget: -1,
    used: 0,           // số booster đã dùng (tính sao)
  };
  hideOverlay();
  hideHome();
  ui.fx.innerHTML = "";
  ui.title.innerHTML = L.name + diffTag(L);
  ui.hint.textContent = L.hint;
  const url = new URL(location.href);
  url.searchParams.set("level", cur + 1);
  history.replaceState(null, "", url);

  if (L.errors.length) {
    ui.board.innerHTML = "";
    showPanel(`<h2>Màn bị lỗi dữ liệu</h2><div class="err">${L.errors.map((e) => "• " + e).join("<br>")}</div>
      <div class="actions"><button class="btn" data-act="menu">Chọn màn khác</button></div>`);
    return;
  }
  renderAll();
}

const TIERS = ["Dễ", "Bình thường", "Khá khó", "Khó", "Siêu khó"];
function diffTag(lv) {
  if (!lv.difficulty) return "";
  const n = TIERS.indexOf(lv.difficulty) + 1 || 3;
  return `<span class="diff-tag diff-${n}">${lv.difficulty}</span>`;
}

function renderAll() {
  layout();
  renderBoard();
  buildSlots();
  ui.trayCats.innerHTML = "";
  trayEls = new Map();
  renderTray();
  updateHud();
}

/* Hình học bàn chơi: hàng/cột ở mép ngoài không có ô sàn nào là viền (ván gỗ, góc đá)
   → vẽ mỏng (THIN × ô thường) để mèo được to nhất. Tường bên trong là khối gỗ đủ ô. */
const THIN = 0.42;
let geo = { colX: [], colW: [], rowY: [], rowH: [] };

function layout() {
  const pad = 12;
  const aw = ui.wrap.clientWidth - pad;
  const ah = ui.wrap.clientHeight - pad;
  const colU = [], rowU = [];
  for (let x = 0; x < L.w; x++) {
    let full = x > 0 && x < L.w - 1;
    for (let y = 0; y < L.h; y++) if (L.cells[y * L.w + x] === "floor") full = true;
    colU.push(full ? 1 : THIN);
  }
  for (let y = 0; y < L.h; y++) {
    let full = y > 0 && y < L.h - 1;
    for (let x = 0; x < L.w; x++) if (L.cells[y * L.w + x] === "floor") full = true;
    rowU.push(full ? 1 : THIN);
  }
  const sum = (a) => a.reduce((p, v) => p + v, 0);
  cs = Math.max(20, Math.floor(Math.min(aw / sum(colU), ah / sum(rowU), 100)));
  const acc = (units) => {
    const pos = [], size = [];
    let p = 0;
    for (const u of units) { const sz = Math.round(u * cs); pos.push(p); size.push(sz); p += sz; }
    return [pos, size, p];
  };
  let W, H;
  [geo.colX, geo.colW, W] = acc(colU);
  [geo.rowY, geo.rowH, H] = acc(rowU);
  geo.W = W;
  geo.H = H;
}

/** Góc trên-trái của một phần tử cỡ cs×cs đặt giữa ô (x, y). */
function cellPos(x, y) {
  return [geo.colX[x] + (geo.colW[x] - cs) / 2, geo.rowY[y] + (geo.rowH[y] - cs) / 2];
}

function renderBoard() {
  ui.board.innerHTML = "";
  ui.board.style.width = geo.W + "px";
  ui.board.style.setProperty("--cs", cs + "px");
  ui.board.style.height = geo.H + "px";
  for (let y = 0; y < L.h; y++) {
    for (let x = 0; x < L.w; x++) {
      const type = L.cells[y * L.w + x];
      if (type === "void") continue;
      const t = document.createElement("div");
      t.className = `tile ${type}${(x + y) % 2 ? " alt" : ""}`;
      if (type === "wall") t.style.backgroundImage = `url("assets/tiles/${wallTile(x, y)}.webp")`;
      placeTile(t, x, y);
      ui.board.append(t);
    }
  }
  catEls = L.cats.map((c) => {
    if (S.removed[c.id]) return null;
    const el = makeCat(c.color);
    el.dataset.id = c.id;
    el.style.setProperty("--d", `${-Math.random() * 1.4}s`);
    place(el, c.x, c.y);
    ui.board.append(el);
    return el;
  });
  refreshEyes();
  updateTutorial();
}

const passableAt = (x, y) =>
  x >= 0 && y >= 0 && x < L.w && y < L.h && ["floor", "exit"].includes(L.cells[y * L.w + x]);

/** Chọn ảnh tile cho ô tường: góc = đá, viền ngang/dọc = ván gỗ, bên trong = khối gỗ. */
function wallTile(x, y) {
  const thinCol = geo.colW[x] < cs, thinRow = geo.rowH[y] < cs;
  // viền đối xứng: ván trơn xen ván dấu chân, tính theo khoảng cách tới góc gần nhất
  if (thinCol && thinRow) return "stone";
  if (thinRow) return Math.min(x, L.w - 1 - x) % 2 ? "plank-h1" : "plank-h2";
  if (thinCol) return Math.min(y, L.h - 1 - y) % 2 ? "plank-v1" : "plank-v2";
  return `block${(x * 5 + y * 3) % 7 + 1}`;
}

function placeTile(el, x, y) {
  el.style.left = geo.colX[x] + "px";
  el.style.top = geo.rowY[y] + "px";
  el.style.width = geo.colW[x] + "px";
  el.style.height = geo.rowH[y] + "px";
}

function place(el, x, y) {
  const [px, py] = cellPos(x, y);
  el.style.left = px + "px";
  el.style.top = py + "px";
  el.style.width = el.style.height = cs + "px";
}

function makeCat(color) {
  const el = document.createElement("div");
  el.className = "cat";
  for (const state of ["awake", "asleep"]) {
    const img = new Image();
    img.className = state;
    img.alt = "";
    img.draggable = false;
    img.src = `assets/cats/${color}-${state}.webp`;
    img.onerror = () => el.classList.add("nosprite");
    el.append(img);
  }
  const fb = document.createElement("div");
  fb.className = "fallback";
  fb.style.background = FALLBACK[color] || color;
  const zz = document.createElement("span");
  zz.className = "zz";
  zz.textContent = "z";
  el.append(fb, zz);
  return el;
}

/** Cập nhật mèo nào thức (bấm được) / ngủ (bị chặn). */
function refreshEyes() {
  freeSet = new Set(freeCats(L, S.removed));
  catEls.forEach((el, id) => {
    if (!el) return;
    const awake = freeSet.has(id);
    el.classList.toggle("awake", awake);
    el.classList.toggle("asleep", !awake);
  });
}

function buildSlots() {
  ui.slots.innerHTML = "";
  ui.slots.style.gridTemplateColumns = `repeat(${L.slots}, 1fr)`;
  slotEls = [];
  for (let i = 0; i < L.slots; i++) {
    const s = document.createElement("div");
    s.className = "slot";
    const bed = new Image();
    bed.src = "assets/ui/bed.webp";
    bed.alt = "";
    s.append(bed);
    ui.slots.append(s);
    slotEls.push(s);
  }
}

function slotBox(i) {
  const a = slotEls[i].getBoundingClientRect();
  const base = ui.trayCats.getBoundingClientRect();
  return { x: a.left - base.left, y: a.top - base.top, size: a.width, left: a.left, top: a.top };
}

function renderTray() {
  S.tray.forEach((e, i) => {
    if (!e.arrived) return;
    let el = trayEls.get(e.uid);
    const b = slotBox(i);
    if (!el) {
      el = makeCat(e.color);
      el.classList.add("awake", "land");
      // đặt thẳng vào ô của nó; nếu không, con mới sẽ trượt từ góc trái (chỗ nhà mèo) sang
      el.style.transition = "none";
      el.style.width = el.style.height = b.size + "px";
      el.style.transform = `translate(${b.x}px, ${b.y}px)`;
      ui.trayCats.append(el);
      void el.offsetWidth;
      el.style.transition = "";
      trayEls.set(e.uid, el);
    }
    el.style.width = el.style.height = b.size + "px";
    el.style.transform = `translate(${b.x}px, ${b.y}px)`;
  });
  const danger = S.tray.length >= L.slots - 1 && !S.over;
  slotEls.forEach((s, i) => s.classList.toggle("danger", danger && i >= S.tray.length));
}

function tap(id, fromQueue = false) {
  if (!S || S.over || S.removed[id]) return;
  const el = catEls[id];
  if (!el) return;
  audio();
  if (S.tut >= 0 && id !== S.tutTarget) {
    shake(el);
    sfx("bump");
    return;
  }
  if (!fromQueue) {
    if (S.queue.includes(id)) return;
    // Hàng đầy chỗ hiển thị nhưng sắp có bộ 3 ghép xong (mèo đang bay), hoặc đã có lượt đang chờ:
    // xếp lượt bấm vào hàng chờ để giữ đúng thứ tự, thay vì từ chối người chơi bấm nhanh.
    const waitForMatch = S.tray.length >= L.slots && logicalFill() < L.slots;
    if (S.queue.length || waitForMatch) {
      S.queue.push(id);
      el.classList.add("queued");
      return;
    }
  }
  el.classList.remove("queued");
  if (!freeSet.has(id)) {
    shake(el);
    sfx("bump");
    return;
  }
  if (S.tray.length >= L.slots) {
    shake(ui.tray);
    sfx("bump");
    return;
  }
  clearHint();
  S.history.push(snapshot());

  const cat = L.cats[id];
  const path = pathToExit(L, S.removed, id);
  S.removed[id] = 1;
  const idx = trayInsertIndex(S.tray.map((e) => e.color), cat.color);
  const entry = { uid: ++S.uid, id, color: cat.color, arrived: false };
  S.tray.splice(idx, 0, entry);
  S.inFlight++;
  catEls[id] = null;
  sfx("tap");
  meta.stats.cats++;
  saveMeta();

  fly(el, path, entry);
  refreshEyes();
  renderTray();
  updateHud();
  if (S.tut >= 0) {
    S.tut++;
    if (S.tut >= L.tutorial.length) {
      S.tut = -1;
      removeTutorial();
      if (L.tutorialDone) showTutorialText(L.tutorialDone, 4000);
    } else updateTutorial();
  }
}

/* ================= hướng dẫn (đọc từ "tutorial" trong file màn) ================= */

/** Mèo nên chạm tiếp: ưu tiên mèo thức cùng loại với mèo đã có trên ổ (để dạy ghép 3), nếu không thì theo bộ giải. */
function tutorialTarget() {
  const counts = {};
  for (const e of S.tray) counts[e.color] = (counts[e.color] || 0) + 1;
  let best = -1, bestCount = 0;
  for (const id of freeSet) {
    const n = counts[L.cats[id].color] || 0;
    if (n > bestCount) { best = id; bestCount = n; }
  }
  if (best >= 0) return best;
  return analyze(L, { removed: S.removed }).solution[0] ?? -1;
}

function removeTutorial() {
  ui.wrap.querySelectorAll(".tut-dim, .tut-hand, .tut-text").forEach((e) => e.remove());
  ui.board.querySelectorAll(".tut-target").forEach((e) => e.classList.remove("tut-target"));
}

function updateTutorial() {
  removeTutorial();
  if (!S || S.tut < 0 || S.over) return;
  S.tutTarget = tutorialTarget();
  const el = catEls[S.tutTarget];
  if (!el) return;
  const cat = L.cats[S.tutTarget];
  const dim = document.createElement("div");
  dim.className = "tut-dim";
  ui.board.append(dim);
  el.classList.add("tut-target");
  const hand = document.createElement("div");
  hand.className = "tut-hand";
  hand.textContent = "👆";
  hand.style.fontSize = cs * 0.9 + "px";
  const [hx, hy] = cellPos(cat.x, cat.y);
  hand.style.left = hx + 0.35 * cs + "px";
  hand.style.top = hy + 0.6 * cs + "px";
  ui.board.append(hand);
  showTutorialText(L.tutorial[S.tut]);
}

function showTutorialText(text, ms = 0) {
  ui.wrap.querySelectorAll(".tut-text").forEach((e) => e.remove());
  const t = document.createElement("div");
  t.className = "tut-text";
  t.textContent = text;
  ui.wrap.append(t);
  // ngay dưới bàn chơi; nếu không đủ chỗ thì nằm đè lên phần dưới của bàn
  const below = ui.board.offsetTop + ui.board.offsetHeight + 14;
  t.style.top = Math.max(0, Math.min(below, ui.wrap.clientHeight - t.offsetHeight - 4)) + "px";
  if (ms) setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, ms);
}

/** Mèo đi theo đường tới cửa, rồi nhảy lên chỗ của nó trên hàng đệm. */
function fly(el, path, entry) {
  const state = S;
  const br = ui.board.getBoundingClientRect();
  el.remove();
  el.classList.remove("asleep", "shake", "hinted", "tut-target", "queued");
  el.classList.add("awake");
  el.style.left = el.style.top = "0px";
  ui.fx.append(el);

  const idx = S.tray.indexOf(entry);
  const slot = slotBox(idx);
  const scale = slot.size / cs;
  const walk = (path.length - 1) * STEP_MS;
  const total = walk + FLY_MS;
  const frames = path.map(([x, y], i) => ({
    transform: `translate(${br.left + cellPos(x, y)[0]}px, ${br.top + cellPos(x, y)[1]}px) scale(1)`,
    offset: total ? (i * STEP_MS) / total : 0,
    easing: "linear",
  }));
  frames[frames.length - 1].easing = "cubic-bezier(.3,.6,.35,1)";
  frames.push({ transform: `translate(${slot.left}px, ${slot.top}px) scale(${scale})`, offset: 1 });

  const anim = el.animate(frames, { duration: total, fill: "forwards" });
  anim.onfinish = () => {
    el.remove();
    if (state !== S) return; // đã chơi lại / đổi màn giữa chừng
    entry.arrived = true;
    S.inFlight--;
    renderTray();
    resolveMatches();
    while (S.queue.length && S.tray.length < L.slots) tap(S.queue.shift(), true);
    if (S.queue.length && !S.inFlight) {
      // không còn mèo nào đang bay để giải phóng chỗ: huỷ các lượt chờ
      for (const q of S.queue) catEls[q]?.classList.remove("queued");
      S.queue = [];
      shake(ui.tray);
    }
    checkEnd();
  };
}

/** Ghép 3 con cùng màu đã đáp xuống hàng đệm. */
function resolveMatches() {
  let matched = false;
  const goHome = [];
  for (const color of new Set(S.tray.map((e) => e.color))) {
    const same = S.tray.filter((e) => e.arrived && e.color === color);
    if (same.length < 3) continue;
    matched = true;
    meta.stats.matches++;
    saveMeta();
    for (const e of same.slice(0, 3)) {
      S.tray.splice(S.tray.indexOf(e), 1);
      const el = trayEls.get(e.uid);
      trayEls.delete(e.uid);
      if (el) goHome.push(el);
    }
  }
  if (goHome.length) sendHome(goHome);
  if (matched) {
    sfx("match");
    setTimeout(() => S && renderTray(), 140);
  }
  renderTray();
}

/** Số chỗ thật sự bị chiếm sau khi các bộ 3 (kể cả đang bay) được ghép: Σ (số con mỗi màu mod 3). */
function logicalFill() {
  const counts = {};
  for (const e of S.tray) counts[e.color] = (counts[e.color] || 0) + 1;
  return Object.values(counts).reduce((a, n) => a + (n % 3), 0);
}

function checkEnd() {
  if (S.inFlight || S.over || S.queue.length) return;
  const left = S.removed.reduce((a, b) => a + (b ? 0 : 1), 0);
  if (left === 0 && S.tray.length === 0) {
    S.over = true;
    S.stars = S.used === 0 ? 3 : S.used <= 2 ? 2 : 1;
    const firstClear = !starsOf(L.file);
    progress[L.file] = Math.max(starsOf(L.file), S.stars);
    saveProgress();
    S.coins = S.stars * 10;           // thưởng xu: 10 xu mỗi sao
    meta.coins += S.coins;
    recordWin(L.file, firstClear);
    removeTutorial();
    setTimeout(() => { celebrate(); sfx("win"); }, 250);
    setTimeout(showWin, 1100);
  } else if (S.tray.length >= L.slots) {
    S.over = true;
    S.lostFull = true;
    renderTray();
    setTimeout(() => showLose("Ổ đã chật kín mà chưa ghép được bộ 3 nào."), 350);
  } else if (left > 0 && freeSet.size === 0) {
    S.over = true;
    setTimeout(() => showLose("Không còn con mèo nào đi ra được."), 350);
  }
}

/* ================= boosters ================= */

function snapshot() {
  return {
    removed: S.removed.slice(),
    tray: S.tray.map((e) => ({ id: e.id, color: e.color })),
    colors: L.cats.map((c) => c.color), // Xáo trộn đổi màu mèo trên bàn
  };
}

function boardBusy() { return !S || S.over || S.inFlight || S.queue.length; }

/** Xáo trộn: đổi chỗ các con mèo còn trên bàn; thử nhiều cách và chọn cách còn giải được. */
function shuffleBoard() {
  if (boardBusy()) return;
  const ids = L.cats.filter((c) => !S.removed[c.id]).map((c) => c.id);
  if (ids.length < 2) return toast("Không còn gì để xáo");
  if (!hasBooster("shuffle")) return noBooster("shuffle");
  const orig = ids.map((id) => L.cats[id].color);
  let found = false;
  for (let t = 0; t < 40 && !found; t++) {
    const perm = orig.slice();
    for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    ids.forEach((id, i) => (L.cats[id].color = perm[i]));
    found = perm.some((c, i) => c !== orig[i]) && analyze(L, { removed: S.removed, maxStates: 300_000 }).solvable === true;
  }
  if (!found) {
    ids.forEach((id, i) => (L.cats[id].color = orig[i]));
    return toast("Không tìm được cách xáo còn thắng được — thử Hoàn tác nhé");
  }
  const snap = snapshot();
  snap.colors = L.cats.map((c, i) => { const k = ids.indexOf(i); return k >= 0 ? orig[k] : c.color; });
  S.history.push(snap);
  spendBooster("shuffle");
  clearHint();
  sfx("match");
  ids.forEach((id) => catEls[id]?.classList.add("shuffling"));
  setTimeout(() => { if (S) { renderBoard(); updateHud(); } }, 260);
}

/** Thêm 1 ô vào hàng ổ (1 lần mỗi màn). Dùng được cả khi vừa thua vì đầy ổ để chơi tiếp. */
function addSlot() {
  if (!S || S.inFlight) return;
  if (S.over && !S.lostFull) return;
  if (S.extraSlot) return toast("Mỗi màn chỉ thêm được 1 ô");
  if (!hasBooster("slot")) return noBooster("slot");
  spendBooster("slot");
  S.extraSlot = true;
  L.slots += 1;
  if (S.lostFull) {
    S.over = false;
    S.lostFull = false;
    if (S.lifeTaken) { addLife(); S.lifeTaken = false; }
    hideOverlay();
  }
  buildSlots();
  ui.trayCats.innerHTML = "";
  trayEls = new Map();
  renderTray();
  updateHud();
  sfx("match");
  toast(`Hàng ổ giờ có ${L.slots} chỗ`);
}

/** Nam châm: kéo đủ số mèo cùng loại với nhóm đang trên hàng ổ (kể cả mèo đang bị chặn) để ghép bộ 3. */
function magnet() {
  if (boardBusy()) return;
  const counts = {};
  for (const e of S.tray) counts[e.color] = (counts[e.color] || 0) + 1;
  let color = null, k = 0;
  for (const [c, n] of Object.entries(counts)) if (n % 3 > k) { k = n % 3; color = c; }
  const board = L.cats.filter((c) => !S.removed[c.id]);
  if (!board.length) return;
  if (!color) { // ổ trống: hút loại mèo bị chặn nhiều nhất
    const blocked = {};
    for (const c of board) if (!freeSet.has(c.id)) blocked[c.color] = (blocked[c.color] || 0) + 1;
    color = Object.keys(blocked).sort((a, b) => blocked[b] - blocked[a])[0] || board[0].color;
  }
  const need = 3 - k;
  const pool = board.filter((c) => c.color === color)
    .sort((a, b) => (freeSet.has(a.id) ? 1 : 0) - (freeSet.has(b.id) ? 1 : 0)); // ưu tiên con đang bị chặn
  if (pool.length < need) return toast("Không đủ mèo để hút");
  if (!hasBooster("magnet")) return noBooster("magnet");
  spendBooster("magnet");
  S.history.push(snapshot());
  clearHint();
  const group = S.tray.filter((e) => e.color === color);
  const targetIdx = group.length ? S.tray.indexOf(group[group.length - 1]) : Math.min(S.tray.length, L.slots - 1);
  const slot = slotBox(targetIdx);
  const state = S;
  let pending = need;
  S.inFlight++;
  sfx("tap");
  for (const c of pool.slice(0, need)) {
    S.removed[c.id] = 1;
    meta.stats.cats++;
    const el = catEls[c.id];
    catEls[c.id] = null;
    const r = el.getBoundingClientRect();
    el.remove();
    el.className = "cat awake";
    el.style.left = el.style.top = "0px";
    ui.fx.append(el);
    const anim = el.animate([
      { transform: `translate(${r.left}px, ${r.top}px) scale(1)` },
      { transform: `translate(${r.left}px, ${r.top - 18}px) scale(1.15) rotate(-8deg)`, offset: 0.25 },
      { transform: `translate(${slot.left}px, ${slot.top}px) scale(${slot.size / cs})` },
    ], { duration: 520, easing: "cubic-bezier(.5,0,.4,1)", fill: "forwards" });
    anim.onfinish = () => {
      burst(el);
      el.remove();
      if (state !== S || --pending > 0) return;
      // cả nhóm cùng loại trên ổ biến mất
      const home = [];
      for (const e of group) {
        S.tray.splice(S.tray.indexOf(e), 1);
        const tel = trayEls.get(e.uid);
        trayEls.delete(e.uid);
        if (tel) home.push(tel);
      }
      if (home.length) sendHome(home);
      meta.stats.matches++;
      saveMeta();
      sfx("match");
      S.inFlight--;
      renderTray();
      checkEnd();
    };
  }
  refreshEyes();
  updateHud();
}

function hasBooster(kind) { return S.free[kind] > 0 || meta.inv[kind] > 0; }
function noBooster(kind) { toast(`Hết lượt ${BOOSTER_NAMES[kind]} — mua thêm trong Cửa hàng 🛒`); }

function undo() {
  if (!S || S.inFlight) return;
  if (!S.history.length) return toast("Chưa có nước nào để hoàn tác");
  if (!hasBooster("undo")) return noBooster("undo");
  spendBooster("undo");
  const snap = S.history.pop();
  if (S.lifeTaken) { addLife(); S.lifeTaken = false; } // hoàn tác ngay sau khi thua: trả lại tim
  S.removed = snap.removed;
  if (snap.colors) L.cats.forEach((c, i) => (c.color = snap.colors[i]));
  S.tray = snap.tray.map((e) => ({ ...e, uid: ++S.uid, arrived: true }));
  S.lostFull = false;
  S.over = false;
  S.queue = [];
  clearHint();
  hideOverlay();
  renderAll();
  resolveMatches(); // con đang bay trong ảnh chụp có thể đã đủ bộ 3
}

function hint() {
  if (!S || S.over || S.inFlight) return;
  if (!hasBooster("hint")) return noBooster("hint");
  const r = leanSolve(L, { removed: S.removed }); // gợi ý theo đường dùng ít ô hàng ổ nhất
  if (!r.solvable || !r.solution.length) {
    toast("Từ đây không còn đường thắng — thử Hoàn tác nhé!");
    return;
  }
  spendBooster("hint");
  clearHint();
  S.hintCat = r.solution[0];
  catEls[S.hintCat]?.classList.add("hinted");
  updateHud();
}

function clearHint() {
  if (S && S.hintCat >= 0) catEls[S.hintCat]?.classList.remove("hinted");
  if (S) S.hintCat = -1;
}

/** Dùng lượt miễn phí của màn trước, hết thì lấy trong túi đồ (mua ở cửa hàng). */
function spendBooster(kind) {
  if (S.free[kind] > 0) S.free[kind]--;
  else if (meta.inv[kind] > 0) { meta.inv[kind]--; saveMeta(); }
  else return false;
  S.used++;
  return true;
}

function updateHud() {
  for (const kind of Object.keys(FREE_BOOSTERS)) {
    const n = S.free[kind] + (meta.inv[kind] || 0);
    document.querySelectorAll(`[data-count="${kind}"]`).forEach((b) => (b.textContent = n));
    const btn = document.querySelector(`[data-boost="${kind}"]`);
    if (!btn) continue;
    let off = n <= 0;
    if (kind === "undo") off ||= !S.history.length;
    else if (kind === "slot") off ||= S.extraSlot || (S.over && !S.lostFull);
    else off ||= S.over;
    btn.disabled = off;
  }
  ui.soundIco.textContent = soundOn ? "🔊" : "🔇";
}

/* ================= overlay ================= */

function showPanel(html) {
  ui.panel.innerHTML = html;
  ui.overlay.hidden = false;
}
function hideOverlay() { ui.overlay.hidden = true; }

function starsOf(file) {
  const v = progress[file];
  return v === true ? 1 : Number(v) || 0; // bản cũ lưu true
}

function showWin() {
  const last = cur === levels.length - 1;
  const heroes = [...new Set(L.cats.map((c) => c.color))].slice(0, 3);
  const stars = [1, 2, 3].map((i) =>
    `<span class="star ${i <= S.stars ? "on" : ""}" style="animation-delay:${0.15 + i * 0.22}s">★</span>`).join("");
  [1, 2, 3].forEach((i) => i <= S.stars && setTimeout(() => tone(700 + i * 180, 0.15, 0, "triangle"), 150 + i * 220));
  showPanel(`<div class="heroes">${heroes.map((c, i) =>
      `<img class="hero jump" style="animation-delay:${i * 0.15}s" src="assets/cats/${c}-awake.webp" alt="">`).join("")}</div>
    <div class="stars">${stars}</div>
    <h2>${last ? "Phá đảo rồi! 🎉" : "Tuyệt vời!"}</h2>
    <p>${last ? "Bạn đã đưa mèo của cả 5 màn về ổ." : "Mèo nào cũng đã về ổ."}
      ${S.stars < 3 ? "<br><small>Không dùng Hoàn tác / Gợi ý để được 3 sao.</small>" : ""}</p>
    <p class="coin-reward"><img src="assets/ui/coin.webp" alt=""> +${S.coins} xu</p>
    <div class="actions">
      <button class="btn secondary" data-act="home" title="Màn hình chính">🏠</button>
      <button class="btn secondary" data-act="restart">Chơi lại</button>
      ${last ? `<button class="btn" data-act="menu">Chọn màn</button>` : `<button class="btn" data-act="next">Màn tiếp ▶</button>`}
    </div>`);
}

function showLose(reason) {
  sfx("lose");
  recordLoss(L.file);
  if (!infiniteLeft()) { loseLife(); S.lifeTaken = true; }
  const canUndo = hasBooster("undo") && S.history.length > 0;
  const canSlot = S.lostFull && !S.extraSlot && hasBooster("slot");
  const left = lives().n;
  showPanel(`<img class="hero" src="assets/cats/gray-asleep.webp" alt="">
    <h2>Thua rồi…</h2><p>${reason}</p>
    <p class="life-loss"><img src="assets/ui/heart.webp" alt="">
      ${S.lifeTaken ? `−1 · còn <b>${left}</b> tim${canUndo ? "<br><small>Hoàn tác để lấy lại tim</small>" : ""}`
        : "Tim vô hạn — không bị trừ tim"}</p>
    <div class="actions">
      <button class="btn secondary" data-act="home" title="Màn hình chính">🏠</button>
      ${canUndo ? `<button class="btn secondary" data-act="undo">↶ Hoàn tác</button>` : ""}
      ${canSlot ? `<button class="btn secondary" data-act="slot">➕ Thêm ô</button>` : ""}
      <button class="btn" data-act="restart">⟲ Chơi lại</button>
    </div>`);
}

function showMenu() {
  const items = levels.map((lv, i) => {
    let info = lv.errors.length ? "lỗi dữ liệu" : `${lv.cats.length} mèo · ${lv.colors.length} loại`;
    const st = starsOf(lv.file);
    return `<button class="btn level-item ${st ? "done" : ""}" data-act="level" data-i="${i}">
      <span>${lv.name}</span><small>${info}</small>${diffTag(lv)}
      <span class="mini-stars">${"★".repeat(st)}${"☆".repeat(3 - st)}</span></button>`;
  }).join("");
  showPanel(`<h2>Chọn màn</h2>
    <p>Chạm mèo đang <b>thức</b> để đưa về hàng ổ. Ghép <b>3 mèo cùng loại</b> để giải phóng chỗ.
    Hàng ổ đầy 7 chỗ là thua.</p>
    <div class="level-list">${items}</div>
    <div class="actions"><button class="btn secondary" data-act="close">Đóng</button></div>`);
}

ui.panel.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  audio();
  const act = b.dataset.act;
  if (act === "restart") startLevel(cur);
  else if (act === "next") startLevel(cur + 1);
  else if (act === "menu") showMenu();
  else if (act === "level") startLevel(Number(b.dataset.i));
  else if (act === "undo") undo();
  else if (act === "slot") addSlot();
  else if (act === "close") hideOverlay();
  else if (act === "home") showHome();
  else if (act === "howto") showHowTo();
  else if (act === "reset-yes") {
    progress = {}; saveProgress();
    localStorage.removeItem(LIVES_KEY);
    resetMeta();
    hideOverlay();
    pages.close();
    toast("Đã xoá tiến độ");
  }
});

/* ================= màn hình chính ================= */

const home = { el: $("#home"), stage: $("#home-stage") };
const IMG_W = 941, IMG_H = 1672; // kích thước ảnh nền assets/ui/home.webp

function isHome() { return !home.el.hidden; }

/** Màn tiếp theo nên chơi: màn đầu tiên chưa có sao, hoặc màn cuối nếu đã phá đảo. */
function nextLevelIndex() {
  const i = levels.findIndex((lv) => !starsOf(lv.file));
  return i < 0 ? levels.length - 1 : i;
}

function showHome() {
  hideOverlay();
  ui.fx.innerHTML = "";
  if (S) S.over = true; // bỏ lượt đang chơi dở
  const url = new URL(location.href);
  url.searchParams.delete("level");
  history.replaceState(null, "", url);
  home.el.hidden = false;
  layoutHome();
  updateHomeStats();
}
function hideHome() { home.el.hidden = true; }

/** Phủ kín màn hình nhất có thể, nhưng không cắt quá ~4% mỗi bên để không mất nút trên ảnh; neo đáy. */
function layoutHome() {
  const W = innerWidth, H = innerHeight;
  const s = Math.min(Math.max(W / IMG_W, H / IMG_H), W / (IMG_W * 0.92), H / (IMG_H * 0.98));
  const w = IMG_W * s, h = IMG_H * s;
  Object.assign(home.stage.style, { width: w + "px", height: h + "px", left: (W - w) / 2 + "px", top: H - h + "px" });
}

function updateHomeStats() {
  const stars = levels.reduce((a, lv) => a + starsOf(lv.file), 0);
  updateLivesUi();
  $("#home-coins").textContent = meta.coins;
  const av = $("#home-avatar");
  av.hidden = meta.avatar === "orange"; // mèo cam đã vẽ sẵn trên ảnh nền
  av.src = `assets/cats/${meta.avatar}-awake.webp`;
  $("#home-play").textContent = `Màn ${nextLevelIndex() + 1}`;
}

function showHowTo() {
  showPanel(`<img class="hero" src="assets/cats/siamese-awake.webp" alt="">
    <h2>Cách chơi</h2>
    <ul class="rules">
      <li>Mèo <b>mở mắt</b> có đường về nhà 🏠 → chạm để mèo lên hàng ổ.</li>
      <li>Mèo <b>đang ngủ</b> 💤 bị mèo khác chặn đường → chạm không được.</li>
      <li>Đủ <b>3 mèo cùng loại</b> trên hàng ổ thì cả 3 được giải phóng.</li>
      <li>Hàng ổ có <b>7 chỗ</b>. Đầy mà chưa ghép được là thua.</li>
      <li>Không dùng Hoàn tác / Gợi ý để được <b>3 sao</b>.</li>
    </ul>
    <div class="actions"><button class="btn" data-act="close">Đã hiểu!</button></div>`);
}

function heartsAt(x, y) {
  for (let i = 0; i < 6; i++) {
    const h = new Image();
    h.src = "assets/ui/heart.webp";
    h.className = "heart-pop";
    h.style.left = x + (Math.random() - 0.5) * 60 + "px";
    h.style.top = y + (Math.random() - 0.5) * 30 + "px";
    h.style.setProperty("--dx", (Math.random() - 0.5) * 120 + "px");
    h.style.animationDelay = i * 0.06 + "s";
    ui.fx.append(h);
    setTimeout(() => h.remove(), 1500);
  }
}

home.stage.addEventListener("click", (e) => {
  const b = e.target.closest("[data-home]");
  if (!b) return;
  audio();
  const act = b.dataset.home;
  if (act === "play") startLevel(nextLevelIndex());
  else if (act === "levels") showMenu();
  else if (act === "lives") showLivesInfo();
  else if (act === "settings") pages.showSettings();
  else if (act === "howto") showHowTo();
  else if (act === "profile") pages.showProfile();
  else if (act === "cat" || act === "home") { meow(); heartsAt(e.clientX, e.clientY); }
  else if (act === "shop") pages.showShop();
  else if (act === "trophy") { sfx("bump"); toast("🔒 Giải đấu chưa mở khóa"); }
});

const pages = initPages({
  levels: () => levels,
  starsOf, nextLevelIndex, lives, setLives, MAX_LIVES,
  toast, sfx, audio, showPanel, showHowTo, toggleSound, setMusic,
  soundOn: () => soundOn,
  onChange: () => { updateHomeStats(); if (S) updateHud(); },
});

/* ================= hiệu ứng ================= */

function shake(el) {
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
  setTimeout(() => el.classList.remove("shake"), 350);
}

/** Bộ 3 cùng loại nhảy khỏi hàng ổ và chạy vào nhà mèo bên trái. */
function sendHome(els) {
  const h = ui.house.getBoundingClientRect();
  const base = ui.trayCats.getBoundingClientRect();
  els.forEach((el, i) => {
    const from = el.style.transform || "translate(0px, 0px)";
    const sz = el.getBoundingClientRect().width;
    const tx = h.left - base.left + h.width / 2 - sz / 2;
    const ty = h.top - base.top + h.height * 0.62 - sz / 2;
    el.style.transition = "none";
    el.style.zIndex = 6;
    el.animate([
      { transform: from },
      { transform: `${from} translateY(-16px) scale(1.12)`, offset: 0.22 },
      { transform: `translate(${tx}px, ${ty}px) scale(.45)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${tx}px, ${ty}px) scale(.2)`, opacity: 0 },
    ], { duration: 460 + i * 80, easing: "ease-in", fill: "forwards" }).onfinish = () => el.remove();
  });
  setTimeout(() => {
    ui.house.classList.remove("bounce");
    void ui.house.offsetWidth;
    ui.house.classList.add("bounce");
    burst(ui.house);
  }, 560);
}

function burst(el) {
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 5; i++) {
    const p = new Image();
    p.src = "assets/ui/paw.webp";
    p.className = "paw-burst";
    const a = (Math.PI * 2 * i) / 5 + Math.random();
    p.style.left = r.left + r.width / 2 + "px";
    p.style.top = r.top + r.height / 2 + "px";
    p.style.setProperty("--dx", Math.cos(a) * 50 + "px");
    p.style.setProperty("--dy", Math.sin(a) * 50 + "px");
    ui.fx.append(p);
    setTimeout(() => p.remove(), 650);
  }
}

/** Pháo giấy khi thắng: tim, cá, dấu chân và giấy màu rơi từ trên xuống. */
function celebrate() {
  const W = innerWidth, H = innerHeight;
  const pics = ["heart", "fish", "paw", "coin"];
  const colors = ["#ff8fab", "#ffc93c", "#7bd389", "#6fb7ff", "#ff9f43", "#c39bff"];
  for (let i = 0; i < 80; i++) {
    const isPic = Math.random() < 0.45;
    const p = isPic ? new Image() : document.createElement("div");
    if (isPic) p.src = `assets/ui/${pics[i % pics.length]}.webp`;
    else p.style.background = colors[i % colors.length];
    p.className = isPic ? "confetti pic" : "confetti";
    const size = isPic ? 22 + Math.random() * 18 : 8 + Math.random() * 8;
    p.style.width = size + "px";
    p.style.height = (isPic ? size : size * 1.6) + "px";
    p.style.left = Math.random() * W + "px";
    ui.fx.append(p);
    const drift = (Math.random() - 0.5) * 160;
    const rot = (Math.random() - 0.5) * 900;
    p.animate(
      [{ transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
       { transform: `translate(${drift}px, ${H + 80}px) rotate(${rot}deg)`, opacity: 0.9 }],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 700, easing: "cubic-bezier(.25,.5,.45,1)", fill: "backwards" },
    ).onfinish = () => p.remove();
  }
  // nhà mèo nảy lên vui mừng
  ui.board.querySelectorAll(".tile.exit img").forEach((img) =>
    img.animate([{ transform: "translateX(-50%) scale(1)" }, { transform: "translateX(-50%) translateY(-18%) scale(1.15)" },
      { transform: "translateX(-50%) scale(1)" }], { duration: 450, iterations: 3 }));
}

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 1800);
}

let actx = null;
function audio() {
  if (!actx && (soundOn || meta.music)) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* không có âm thanh */ }
  }
  if (actx?.state === "suspended") actx.resume();
}
function tone(freq, dur, when = 0, type = "sine", vol = 0.15) {
  if (!actx || !soundOn) return;
  const t = actx.currentTime + when;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 1.25, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur);
}
function meow() {
  if (!actx || !soundOn) return;
  const t = actx.currentTime;
  const o = actx.createOscillator();
  const f = actx.createBiquadFilter();
  const g = actx.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(520, t);
  o.frequency.linearRampToValueAtTime(880, t + 0.12);
  o.frequency.linearRampToValueAtTime(600, t + 0.42);
  f.type = "lowpass";
  f.frequency.setValueAtTime(1200, t);
  f.frequency.linearRampToValueAtTime(2400, t + 0.12);
  f.frequency.linearRampToValueAtTime(900, t + 0.42);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  o.connect(f).connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + 0.46);
}

/** Nhạc nền nhẹ tạo bằng Web Audio (không cần file nhạc). */
let musicTimer = 0;
function setMusic(on) {
  clearInterval(musicTimer);
  musicTimer = 0;
  if (!on) return;
  audio();
  const melody = [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1046, 988, 784, 659, 587];
  let i = 0;
  musicTimer = setInterval(() => {
    if (!actx || document.hidden || actx.state !== "running") return;
    const t = actx.currentTime;
    const f = melody[i++ % melody.length];
    for (const [freq, vol, dur] of [[f, 0.03, 0.42], [f / 2, 0.022, 0.8]]) {
      if (freq === f / 2 && i % 2) continue;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + dur);
    }
  }, 420);
}

function sfx(kind) {
  if (kind === "bump") vibrate(15);
  else if (kind === "match") vibrate(35);
  else if (kind === "lose") vibrate([120, 60, 120]);
  else if (kind === "win") vibrate([40, 40, 40, 40, 80]);
  if (kind === "tap") tone(660, 0.09, 0, "triangle");
  else if (kind === "bump") tone(160, 0.12, 0, "square", 0.06);
  else if (kind === "match") [880, 1100, 1320].forEach((f, i) => tone(f, 0.12, i * 0.06, "triangle"));
  else if (kind === "win") [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, i * 0.11, "triangle"));
  else if (kind === "lose") [330, 262, 196].forEach((f, i) => tone(f, 0.22, i * 0.14, "sine"));
}

/* ================= input ================= */

ui.board.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".cat");
  if (el) tap(Number(el.dataset.id));
});
$("#btn-restart").addEventListener("click", () => { audio(); L && startLevel(cur); });
$("#btn-menu").addEventListener("click", () => { audio(); levels.length && showHome(); });
const BOOST_FN = { undo, hint, shuffle: shuffleBoard, slot: addSlot, magnet };
document.querySelectorAll("[data-boost]").forEach((b) =>
  b.addEventListener("click", () => { audio(); BOOST_FN[b.dataset.boost](); updateHud(); }));
function toggleSound() {
  soundOn = !soundOn;
  localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off");
  audio();
  ui.soundIco.textContent = soundOn ? "🔊" : "🔇";
}

document.addEventListener("keydown", (e) => {
  if (isHome() || !S) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea")) return; // không cướp Ctrl+R, ô nhập tên…
  if (e.key === "r" || e.key === "R") startLevel(cur);
  else if (e.key === "z" || e.key === "Z") undo();
  else if (e.key === "h" || e.key === "H") hint();
  else if (e.key === "s" || e.key === "S") shuffleBoard();
  else if (e.key === "a" || e.key === "A") addSlot();
  else if (e.key === "m" || e.key === "M") magnet();
});

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (isHome()) layoutHome();
    if (!L || L.errors.length) return;
    layout();
    renderBoard();
    if (S.hintCat >= 0) catEls[S.hintCat]?.classList.add("hinted");
    renderTray();
  }, 120);
});

/* ================= khởi động ================= */

/* ================= mạng (tim) ================= */

/** Đọc số tim hiện tại, cộng các tim đã hồi theo thời gian. Lưu localStorage: { n, t } (t = mốc bắt đầu hồi). */
function lives() {
  let st;
  try { st = JSON.parse(localStorage.getItem(LIVES_KEY)); } catch { st = null; }
  if (!st || typeof st.n !== "number") st = { n: MAX_LIVES, t: Date.now() };
  const now = Date.now();
  if (st.n >= MAX_LIVES) { st.n = MAX_LIVES; st.t = now; }
  else {
    const gained = Math.floor((now - st.t) / LIFE_REGEN_MS);
    if (gained > 0) {
      st.n = Math.min(MAX_LIVES, st.n + gained);
      st.t = st.n >= MAX_LIVES ? now : st.t + gained * LIFE_REGEN_MS;
    }
  }
  localStorage.setItem(LIVES_KEY, JSON.stringify(st));
  return { n: st.n, nextIn: st.n >= MAX_LIVES ? 0 : LIFE_REGEN_MS - (now - st.t) };
}
function setLives(n) {
  const cur = lives();
  let st = JSON.parse(localStorage.getItem(LIVES_KEY));
  if (cur.n >= MAX_LIVES && n < MAX_LIVES) st.t = Date.now(); // bắt đầu đếm hồi
  st.n = Math.max(0, Math.min(MAX_LIVES, n));
  localStorage.setItem(LIVES_KEY, JSON.stringify(st));
  updateLivesUi();
}
function loseLife() { setLives(lives().n - 1); }
function addLife() { setLives(lives().n + 1); }

function fmtTime(ms) {
  const sec = Math.ceil(ms / 1000);
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

function updateLivesUi() {
  const { n, nextIn } = lives();
  const inf = infiniteLeft();
  $("#home-lives").textContent = inf ? "∞" : n;
  $("#home-lives-text").textContent = inf ? fmtTime(inf) : n >= MAX_LIVES ? "Full" : fmtTime(nextIn);
  $("#lives-mini").textContent = inf ? "∞" : n;
  const t = $("#lives-timer");
  if (t) t.textContent = n >= MAX_LIVES ? "Đã đầy tim!" : fmtTime(nextIn);
}
setInterval(updateLivesUi, 1000);

function showNoLives() {
  const { nextIn } = lives();
  showPanel(`<img class="hero" src="assets/ui/heart.webp" alt="" style="filter:grayscale(.6)">
    <h2>Hết tim rồi!</h2>
    <p>Mỗi lần thua mất 1 tim. Tim tự hồi 1 cái mỗi ${LIFE_REGEN_MS / 60000} phút.</p>
    <p>Tim tiếp theo sau: <b id="lives-timer">${fmtTime(nextIn)}</b></p>
    <div class="actions"><button class="btn" data-act="home">🏠 Về nhà</button></div>`);
}

function showLivesInfo() {
  const { n, nextIn } = lives();
  showPanel(`<div class="hearts-row">${Array.from({ length: MAX_LIVES }, (_, i) =>
      `<img src="assets/ui/heart.webp" class="${i < n ? "" : "empty"}" alt="">`).join("")}</div>
    <h2>${n}/${MAX_LIVES} tim</h2>
    <p>Thua một màn mất 1 tim (hoàn tác ngay thì được trả lại).<br>Tim tự hồi 1 cái mỗi ${LIFE_REGEN_MS / 60000} phút.</p>
    ${n < MAX_LIVES ? `<p>Tim tiếp theo sau: <b id="lives-timer">${fmtTime(nextIn)}</b></p>` : ""}
    <div class="actions"><button class="btn" data-act="close">Đóng</button></div>`);
}

(async function boot() {
  try {
    await loadLevels();
  } catch (err) {
    ui.title.textContent = "Không tải được màn chơi";
    ui.hint.innerHTML = location.protocol === "file:"
      ? "Hãy mở game qua web server (xem README), không mở trực tiếp file index.html."
      : String(err.message);
    document.body.classList.remove("booting");
    return;
  }
  ui.soundIco.textContent = soundOn ? "🔊" : "🔇";
  if (meta.coins === null) { // lần đầu có ví: quy đổi số sao đã có thành xu
    meta.coins = levels.reduce((a, lv) => a + starsOf(lv.file), 0) * 10;
    saveMeta();
  }
  if (meta.music) setMusic(true);
  updateLivesUi();
  const q = Number(new URLSearchParams(location.search).get("level"));
  if (q >= 1 && (lives().n > 0 || infiniteLeft())) startLevel(q - 1); // ?level=N: vào thẳng màn (tiện khi chấm bài / test)
  else showHome();
  document.body.classList.remove("booting");
})();

// Cổng debug cho kiểm thử trong console: __game.S (trạng thái lượt chơi), __game.L (màn hiện tại)
window.__game = { get S() { return S; }, get L() { return L; } };
