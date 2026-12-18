// Dữ liệu người chơi ngoài màn chơi: xu, túi đồ, tim vô hạn, thống kê, hồ sơ, cài đặt.
// Tất cả lưu trong localStorage của máy (game không có máy chủ).

const KEY = "meo-ve-o.meta";

const DEFAULTS = () => ({
  coins: null,                 // null = chưa khởi tạo (main.js quy đổi từ số sao đã có)
  inv: { undo: 0, hint: 0, shuffle: 0, slot: 0, magnet: 0 }, // booster mua ở cửa hàng, dùng khi hết lượt miễn phí của màn
  infUntil: 0,                 // tim vô hạn tới thời điểm này (ms)
  bought: {},                  // gói chỉ mua 1 lần
  daily: "",                   // ngày đã nhận quà (YYYY-MM-DD)
  stats: { wins: 0, losses: 0, firstTry: 0, matches: 0, cats: 0, streak: 0, bestStreak: 0 },
  lost: {},                    // màn đã từng thua (để tính "thắng ngay lần đầu")
  name: "Người chơi",
  avatar: "orange",
  music: false,
  vibrate: true,
});

function load() {
  let m = null;
  try { m = JSON.parse(localStorage.getItem(KEY)); } catch { /* bỏ qua dữ liệu hỏng */ }
  const d = DEFAULTS();
  if (!m || typeof m !== "object") return d;
  return { ...d, ...m, inv: { ...d.inv, ...m.inv }, stats: { ...d.stats, ...m.stats } };
}

export const meta = load();

export function saveMeta() {
  localStorage.setItem(KEY, JSON.stringify(meta));
}

export function resetMeta() {
  const d = DEFAULTS();
  for (const k of Object.keys(meta)) delete meta[k];
  Object.assign(meta, d, { coins: 0 });
  saveMeta();
}

export function vibrate(pattern) {
  // trình duyệt chỉ cho rung sau khi người dùng đã chạm vào trang
  if (meta.vibrate && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(pattern);
}

export function infiniteLeft() {
  return Math.max(0, meta.infUntil - Date.now());
}

export function addInfinite(ms) {
  meta.infUntil = Math.max(Date.now(), meta.infUntil) + ms;
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Thống kê khi kết thúc màn. */
export function recordWin(file, firstClear) {
  const s = meta.stats;
  s.wins++;
  s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  if (firstClear && !meta.lost[file]) s.firstTry++;
  saveMeta();
}
export function recordLoss(file) {
  meta.stats.losses++;
  meta.stats.streak = 0;
  meta.lost[file] = true;
  saveMeta();
}

/* ---------- sao lưu / khôi phục bằng mã ---------- */
const BACKUP_KEYS = ["meo-ve-o.progress", "meo-ve-o.lives", "meo-ve-o.sound", KEY];

export function exportCode() {
  const data = {};
  for (const k of BACKUP_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return "MEO1." + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}

export function importCode(code) {
  const raw = String(code).trim();
  if (!raw.startsWith("MEO1.")) throw new Error("Mã không đúng định dạng");
  const data = JSON.parse(decodeURIComponent(escape(atob(raw.slice(5)))));
  for (const k of Object.keys(data)) {
    if (!BACKUP_KEYS.includes(k)) throw new Error("Mã chứa dữ liệu lạ");
  }
  for (const k of BACKUP_KEYS) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
}
