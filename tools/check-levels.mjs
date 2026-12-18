// Kiểm tra tất cả các màn trong levels/index.json:
//   - dữ liệu hợp lệ (ký tự, số mèo mỗi màu chia hết cho 3, có cửa ra)
//   - giải được hay không, kèm một lời giải mẫu
//   - các chỉ số độ khó: tỉ lệ thắng khi bấm ngẫu nhiên, số ô hàng ổ tối thiểu cần dùng,
//     số trạng thái, số nước đi đầu an toàn
//
// Chạy:  node tools/check-levels.mjs            (tất cả màn)
//        node tools/check-levels.mjs levels/level-03.json   (một file bất kỳ)
import { readFile } from "node:fs/promises";
import { resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLevel, analyze, leanSolve } from "../src/core.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadJson(p) {
  return JSON.parse(await readFile(p, "utf8"));
}

let files = process.argv.slice(2).map((f) => resolve(f));
if (files.length === 0) {
  const index = await loadJson(resolve(root, "levels/index.json"));
  files = index.levels.map((f) => resolve(root, "levels", f));
}

let failed = false;
const rows = [];
for (const file of files) {
  const level = parseLevel(await loadJson(file), basename(file));
  if (level.errors.length) {
    failed = true;
    console.log(`\n✗ ${level.file}`);
    for (const e of level.errors) console.log("   - " + e);
    continue;
  }
  const t0 = performance.now();
  const r = analyze(level);
  const ms = Math.round(performance.now() - t0);
  if (r.solvable !== true) failed = true;
  rows.push({
    "màn": level.file,
    "mèo": level.cats.length,
    "màu": level.colors.length,
    "giải được": r.solvable === true ? "✓" : r.solvable === null ? "? (quá lớn)" : "✗",
    "thắng nếu bấm bừa": (r.winRate * 100).toFixed(1) + "%",
    "nước đầu an toàn": r.safeFirst,
    "ô cần dùng": leanSolve(level).slotsNeeded,
    "trạng thái": r.states,
    "ngõ cụt": r.deadStates,
    "ms": ms,
  });
  if (r.solvable) {
    const order = r.solution.map((id) => {
      const c = level.cats[id];
      return `${c.color}(${c.x},${c.y})`;
    });
    console.log(`\n${level.file} — lời giải mẫu:\n   ${order.join(" → ")}`);
  }
}

console.log();
console.table(rows);
if (failed) {
  console.log("Có màn lỗi hoặc không giải được.");
  process.exit(1);
}
console.log("Tất cả các màn đều giải được.");
