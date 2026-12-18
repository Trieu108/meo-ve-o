// Sinh màn tự động từ một "khuôn" bản đồ.
// Khuôn là file JSON giống file màn, nhưng chỗ đặt mèo ghi bằng ký tự 'c'.
// Công cụ rải màu ngẫu nhiên vào các ô 'c', chạy bộ giải và giữ phương án
// GIẢI ĐƯỢC có tỉ lệ thắng khi bấm bừa gần với mục tiêu nhất.
//
// Chạy:  node tools/gen-level.mjs <khuôn.json> <số màu> <tỉ lệ thắng mục tiêu 0..1> [số lần thử]
// Ví dụ: node tools/gen-level.mjs tools/templates/maze.json 6 0.05 300 > levels/level-06.json
import { readFile } from "node:fs/promises";
import { parseLevel, analyze } from "../src/core.js";

const [templateFile, nColors = "4", target = "0.3", tries = "200", needSlots = "0"] = process.argv.slice(2);
if (!templateFile) {
  console.error("Cách dùng: node tools/gen-level.mjs <khuôn.json> <số màu> <tỉ lệ thắng> [số lần thử] [số ô tối đa cần dùng]");
  process.exit(1);
}

// Thứ tự ưu tiên: các loại dễ phân biệt nhất trước. Không dùng "calico" (tam thể) vì quá giống mèo cam.
const PALETTE = ["orange", "white", "black", "siamese", "gray", "bluegray", "cream", "fluffy"];
const LETTERS = "OWBSGLRF";

const template = JSON.parse(await readFile(templateFile, "utf8"));
const spots = [];
template.grid.forEach((row, y) => [...row].forEach((ch, x) => ch === "c" && spots.push([x, y])));
const k = Number(nColors);
if (spots.length % 3 !== 0 || spots.length / 3 < k) {
  console.error(`Khuôn có ${spots.length} ô 'c' — cần là bội số của 3 và đủ cho ${k} màu`);
  process.exit(1);
}

// Chia đều: mỗi màu có bội số của 3 con
const bag = [];
for (let i = 0; i < spots.length / 3; i++) bag.push(i % k, i % k, i % k);

const legend = {};
for (let i = 0; i < k; i++) legend[LETTERS[i]] = PALETTE[i];

let best = null;
for (let t = 0; t < Number(tries); t++) {
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  const grid = template.grid.map((r) => [...r]);
  spots.forEach(([x, y], i) => (grid[y][x] = LETTERS[bag[i]]));
  const data = { ...template, legend, grid: grid.map((r) => r.join("")) };
  const r = analyze(parseLevel(data), { maxStates: 500_000 });
  if (r.solvable !== true) continue;
  // giới hạn áp lực hàng ổ: phải thắng được khi chỉ dùng tối đa needSlots ô
  if (Number(needSlots) && analyze({ ...parseLevel(data), slots: Number(needSlots) }).solvable !== true) continue;
  const score = Math.abs(r.winRate - Number(target));
  if (!best || score < best.score) best = { score, data, r };
}

if (!best) {
  console.error("Không tìm được phương án giải được — thử khuôn khác hoặc ít màu hơn");
  process.exit(1);
}
console.error(`Tỉ lệ thắng khi bấm bừa: ${(best.r.winRate * 100).toFixed(2)}%  (trạng thái: ${best.r.states})`);
console.log(JSON.stringify(best.data, null, 2));
