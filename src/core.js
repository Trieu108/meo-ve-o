// Logic thuần của game — không đụng tới DOM.
// Dùng chung cho game trên trình duyệt (src/main.js) và công cụ Node (tools/*.mjs).

export const DIRS = [[0, 1], [1, 0], [-1, 0], [0, -1]];

/**
 * Đọc dữ liệu một màn (JSON) thành cấu trúc dùng trong game.
 * Ký hiệu trong "grid":
 *   ' '  ô trống ngoài bản đồ (không vẽ)
 *   '#'  tường
 *   '.'  sàn trống
 *   'E'  cửa ra (mèo đi tới đây là về được ổ)
 *   chữ cái khác  một con mèo, màu tra trong "legend"
 */
export function parseLevel(data, file = "") {
  const errors = [];
  const grid = data.grid || [];
  const legend = data.legend || {};
  const h = grid.length;
  const w = Math.max(0, ...grid.map((r) => r.length));
  const cells = new Array(w * h).fill("void");
  const cats = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = grid[y][x] ?? " ";
      const i = y * w + x;
      if (ch === " ") cells[i] = "void";
      else if (ch === "#") cells[i] = "wall";
      else if (ch === ".") cells[i] = "floor";
      else if (ch === "E") cells[i] = "exit";
      else if (legend[ch]) {
        cells[i] = "floor";
        cats.push({ id: cats.length, x, y, color: legend[ch] });
      } else errors.push(`Ký tự lạ '${ch}' ở (${x},${y})`);
    }
  }

  const colors = [...new Set(cats.map((c) => c.color))];
  for (const color of colors) {
    const n = cats.filter((c) => c.color === color).length;
    if (n % 3 !== 0) errors.push(`Màu "${color}" có ${n} con — phải là bội số của 3`);
  }
  if (!cells.includes("exit")) errors.push("Màn chưa có cửa ra 'E'");
  if (cats.length === 0) errors.push("Màn không có con mèo nào");

  return {
    file,
    name: data.name || file,
    hint: data.hint || "",
    difficulty: data.difficulty || "",
    tutorial: Array.isArray(data.tutorial) ? data.tutorial : [], // các câu hướng dẫn, mỗi câu ứng với 1 lần chạm
    tutorialDone: data.tutorialDone || "",
    slots: data.slots ?? 7,
    w, h, cells, cats, colors, errors,
  };
}

const passable = (cell) => cell === "floor" || cell === "exit";

function occupancy(level, removed) {
  const occ = new Int16Array(level.w * level.h).fill(-1);
  for (const c of level.cats) if (!removed[c.id]) occ[c.y * level.w + c.x] = c.id;
  return occ;
}

/** Danh sách id mèo đang "thức" = có đường trống tới cửa ra. */
export function freeCats(level, removed) {
  const { w, h, cells } = level;
  const occ = occupancy(level, removed);
  const seen = new Uint8Array(w * h);
  const queue = [];
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === "exit" && occ[i] < 0) { seen[i] = 1; queue.push(i); }
  }
  const free = new Set();
  while (queue.length) {
    const i = queue.pop();
    const x = i % w, y = (i - x) / w;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (seen[j] || !passable(cells[j])) continue;
      if (occ[j] >= 0) { free.add(occ[j]); continue; } // mèo chặn đường, nhưng chính nó đi ra được
      seen[j] = 1;
      queue.push(j);
    }
  }
  return [...free].sort((a, b) => a - b);
}

/** Đường đi ngắn nhất (danh sách [x,y]) từ một con mèo tới cửa ra, hoặc null. */
export function pathToExit(level, removed, catId) {
  const { w, h, cells } = level;
  const cat = level.cats[catId];
  const occ = occupancy(level, removed);
  const start = cat.y * w + cat.x;
  const prev = new Int32Array(w * h).fill(-2);
  prev[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    if (cells[i] === "exit") {
      const path = [];
      for (let k = i; k !== -1; k = prev[k]) path.push([k % w, Math.floor(k / w)]);
      return path.reverse();
    }
    const x = i % w, y = (i - x) / w;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (prev[j] !== -2 || !passable(cells[j]) || occ[j] >= 0) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

/** Chèn một màu vào hàng đệm, đứng cạnh các con cùng màu (giống game gốc). Trả về vị trí chèn. */
export function trayInsertIndex(trayColors, color) {
  const last = trayColors.lastIndexOf(color);
  return last >= 0 ? last + 1 : trayColors.length;
}

/**
 * Bộ giải / phân tích màn.
 *
 * Nhận xét quan trọng: mỗi con mèo đã bấm đều lên hàng đệm, và hàng đệm chỉ xoá theo bộ 3 cùng màu,
 * nên số con màu c đang nằm trên hàng = (số con màu c đã bấm) mod 3.
 * => Trạng thái game chỉ cần "tập mèo đã bấm"; hàng đệm suy ra được. Memo theo tập đó.
 *
 * Trả về:
 *   solvable       còn đường thắng hay không
 *   solution       một thứ tự bấm thắng được (id mèo)
 *   winRate        xác suất thắng nếu bấm ngẫu nhiên một con mèo đang thức (thước đo độ khó)
 *   states         số trạng thái đã duyệt
 *   deadStates     số trạng thái đã chắc chắn thua dù đi kiểu gì
 *   safeFirst      số nước đi đầu tiên còn thắng được / tổng số nước đi đầu tiên
 */
export function analyze(level, { removed: start, maxStates = 3_000_000 } = {}) {
  const n = level.cats.length;
  const colorIdx = level.cats.map((c) => level.colors.indexOf(c.color));
  const removed = new Uint8Array(n);
  const counts = new Array(level.colors.length).fill(0);
  let mask = 0; // dùng số thực làm bitmask (chính xác tới 52 con mèo)
  if (n > 52) throw new Error("Bộ giải hỗ trợ tối đa 52 con mèo mỗi màn");
  if (start) {
    for (let i = 0; i < n; i++) if (start[i]) { removed[i] = 1; counts[colorIdx[i]]++; mask += 2 ** i; }
  }

  const memo = new Map();
  let deadStates = 0;
  let aborted = false;

  function trayFill() {
    let s = 0;
    for (const c of counts) s += c % 3;
    return s;
  }

  function win(left, fill) {
    if (left === 0) return 1;
    const cached = memo.get(mask);
    if (cached !== undefined) return cached;
    if (memo.size >= maxStates) { aborted = true; return 0; }
    const free = freeCats(level, removed);
    let total = 0;
    for (const id of free) {
      const c = colorIdx[id];
      const newFill = (counts[c] + 1) % 3 === 0 ? fill - 2 : fill + 1;
      if (newFill >= level.slots) continue; // hàng đầy mà không ghép được -> thua
      removed[id] = 1; counts[c]++; mask += 2 ** id;
      total += win(left - 1, newFill);
      removed[id] = 0; counts[c]--; mask -= 2 ** id;
    }
    const p = free.length ? total / free.length : 0;
    if (p === 0) deadStates++;
    memo.set(mask, p);
    return p;
  }

  const left0 = n - removed.reduce((a, b) => a + b, 0);
  const winRate = win(left0, trayFill());

  // Dựng lại một lời giải: mỗi bước chọn nước đi có tỉ lệ thắng ngẫu nhiên cao nhất (an toàn nhất).
  const solution = [];
  const firstMoves = [];
  if (winRate > 0) {
    let left = left0;
    let fill = trayFill();
    while (left > 0) {
      let best = -1, bestP = -1;
      for (const id of freeCats(level, removed)) {
        const c = colorIdx[id];
        const newFill = (counts[c] + 1) % 3 === 0 ? fill - 2 : fill + 1;
        let p = 0;
        if (newFill < level.slots) {
          removed[id] = 1; counts[c]++; mask += 2 ** id;
          p = left === 1 ? 1 : win(left - 1, newFill);
          removed[id] = 0; counts[c]--; mask -= 2 ** id;
        }
        if (solution.length === 0) firstMoves.push({ id, p });
        if (p > bestP) { bestP = p; best = id; }
      }
      if (bestP <= 0) break;
      const c = colorIdx[best];
      fill = (counts[c] + 1) % 3 === 0 ? fill - 2 : fill + 1;
      removed[best] = 1; counts[c]++; mask += 2 ** best;
      solution.push(best);
      left--;
    }
  }

  return {
    solvable: winRate > 0 ? true : aborted ? null : false, // null = quá nhiều trạng thái, chưa kết luận
    solution,
    winRate,
    states: memo.size,
    deadStates,
    safeFirst: firstMoves.length ? `${firstMoves.filter((m) => m.p > 0).length}/${firstMoves.length}` : "-",
    aborted,
  };
}

/**
 * Lời giải dùng ít ô hàng ổ nhất: thử bộ giải với hàng ổ 3, 4, 5… ô, lấy cỡ nhỏ nhất còn thắng được.
 * Trả về kết quả analyze kèm `slotsNeeded`. Dùng cho nút Gợi ý và bộ kiểm tra màn.
 */
export function leanSolve(level, opts = {}) {
  for (let s = 3; s < level.slots; s++) {
    const r = analyze({ ...level, slots: s }, opts);
    if (r.solvable === true) return { ...r, slotsNeeded: s };
  }
  return { ...analyze(level, opts), slotsNeeded: level.slots };
}
