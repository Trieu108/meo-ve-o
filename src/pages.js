// Các màn phụ toàn màn hình: Hồ sơ, Cài đặt, Cửa hàng.
// Nhận các hàm của game qua ctx để không phụ thuộc vòng với main.js.
import { meta, saveMeta, addInfinite, infiniteLeft, today, exportCode, importCode } from "./meta.js";

const CAT_TYPES = ["orange", "white", "gray", "black", "siamese", "bluegray", "cream", "fluffy"];
const HOUR = 3_600_000;

// Hàng trong cửa hàng (giá tính bằng xu kiếm trong game, không có tiền thật)
export const SHOP = {
  special: [
    { id: "starter", name: "Gói khởi đầu", price: 200, once: true, tag: "−60%",
      gives: { inf: HOUR / 2, undo: 1, shuffle: 1, slot: 1, magnet: 1 } },
  ],
  bundles: [
    { id: "kitten", name: "Gói mèo con", price: 400, gives: { inf: HOUR, undo: 2, shuffle: 2, slot: 2, magnet: 2 }, theme: "purple" },
    { id: "chonk", name: "Gói mèo béo", price: 750, gives: { inf: 3 * HOUR, undo: 4, shuffle: 4, slot: 4, magnet: 4, hint: 4 }, theme: "teal" },
  ],
  singles: [
    { id: "refill", name: "Đầy tim", price: 100, gives: { refill: true }, icon: "assets/ui/heart.webp" },
    { id: "undo1", name: "+1 Hoàn tác", price: 40, gives: { undo: 1 }, emoji: "↶" },
    { id: "shuffle1", name: "+1 Xáo trộn", price: 60, gives: { shuffle: 1 }, emoji: "🔀" },
    { id: "slot1", name: "+1 Thêm ô", price: 80, gives: { slot: 1 }, emoji: "➕" },
    { id: "magnet1", name: "+1 Nam châm", price: 100, gives: { magnet: 1 }, emoji: "🧲" },
    { id: "hint1", name: "+1 Gợi ý", price: 50, gives: { hint: 1 }, emoji: "💡" },
  ],
};
const DAILY_COINS = 50;
const BOOST_ICONS = { undo: "↶", shuffle: "🔀", slot: "➕", magnet: "🧲", hint: "💡" };

export function initPages(ctx) {
  const root = document.createElement("div");
  root.className = "page";
  root.hidden = true;
  document.body.append(root);

  let current = null;

  function open(kind, title, body, extraHead = "") {
    current = kind;
    root.className = `page page-${kind}`;
    root.innerHTML = `
      <div class="page-head">
        ${extraHead}
        <div class="ribbon">${title}</div>
        <button class="close-x" data-pg="close" aria-label="Đóng">✕</button>
      </div>
      <div class="page-body">${body}</div>`;
    root.hidden = false;
  }
  function close() {
    root.hidden = true;
    current = null;
    ctx.onChange();
  }
  function rerender() {
    if (current === "profile") showProfile();
    else if (current === "settings") showSettings();
    else if (current === "shop") showShop();
  }

  /* ---------------- Hồ sơ ---------------- */
  function showProfile(picking = false) {
    const lv = ctx.levels();
    const stars = lv.reduce((a, l) => a + ctx.starsOf(l.file), 0);
    const cleared = lv.filter((l) => ctx.starsOf(l.file)).length;
    const st = meta.stats;
    const stat = (icon, label, value) => `
      <div class="stat-card"><div class="stat-ico">${icon}</div>
        <div class="stat-label">${label}</div><div class="stat-val">${value || "–"}</div></div>`;
    open("profile", "Hồ sơ", `
      <div class="profile-card">
        <div class="avatar-frame">
          <img src="assets/cats/${meta.avatar}-awake.webp" alt="">
          <button class="edit-avatar" data-pg="pick" aria-label="Đổi ảnh đại diện">✎</button>
        </div>
        <div class="profile-info">
          <input class="name-input" id="pg-name" maxlength="18" value="${escapeHtml(meta.name)}" aria-label="Tên">
          <div class="profile-sub">🪙 ${meta.coins} xu · ⭐ ${stars}/${lv.length * 3}</div>
        </div>
        <div class="level-badge">Màn<br><b>${ctx.nextLevelIndex() + 1}</b></div>
      </div>
      ${picking ? `<div class="avatar-picker">${CAT_TYPES.map((c) => `
        <button class="avatar-opt ${c === meta.avatar ? "on" : ""}" data-pg="avatar" data-cat="${c}">
          <img src="assets/cats/${c}-awake.webp" alt="${c}"></button>`).join("")}</div>` : ""}
      <div class="section-title">Thống kê</div>
      <div class="stat-grid">
        ${stat("🥇", "Thắng ngay lần đầu", st.firstTry)}
        ${stat("⭐", "Tổng sao", `${stars}/${lv.length * 3}`)}
        ${stat("🏁", "Chuỗi thắng dài nhất", st.bestStreak)}
        ${stat("🏆", "Màn đã qua", `${cleared}/${lv.length}`)}
        ${stat(`<img src="assets/ui/paw.webp" alt="">`, "Mèo đã về ổ", st.cats)}
        ${stat("🧶", "Bộ 3 đã ghép", st.matches)}
      </div>`);
    const name = root.querySelector("#pg-name");
    name.addEventListener("change", () => {
      meta.name = name.value.trim() || "Người chơi";
      saveMeta();
      ctx.toast("Đã đổi tên");
    });
  }

  /* ---------------- Cài đặt ---------------- */
  function showSettings(extra = "") {
    const sw = (key, on, label, icon) => `
      <div class="set-row"><span>${icon} ${label}</span>
        <button class="switch ${on ? "on" : ""}" data-pg="toggle" data-key="${key}" aria-pressed="${on}">
          <span>${on ? "Bật" : "Tắt"}</span><i></i></button></div>`;
    open("settings", "Cài đặt", `
      <div class="set-box">
        ${sw("sound", ctx.soundOn(), "Âm thanh", "🔊")}
        ${sw("music", meta.music, "Nhạc nền", "🎵")}
        ${sw("vibrate", meta.vibrate, "Rung", "📳")}
      </div>
      <div class="set-box">
        <div class="set-title">Lưu tiến độ</div>
        <p class="set-note">Tiến độ được lưu trên máy này. Muốn chơi tiếp ở máy khác, hãy tạo mã sao lưu rồi nhập mã đó ở máy kia.</p>
        <div class="set-actions">
          <button class="btn" data-pg="export">📤 Tạo mã</button>
          <button class="btn secondary" data-pg="import">📥 Nhập mã</button>
        </div>
        ${extra}
      </div>
      <button class="btn big green" data-pg="support">💬 Hỗ trợ · Cách chơi</button>
      <div class="set-small">
        <button class="btn secondary small" data-pg="terms">Điều khoản</button>
        <button class="btn secondary small" data-pg="privacy">Quyền riêng tư</button>
      </div>
      <button class="link-danger" data-pg="reset">Xoá toàn bộ tiến độ</button>`);
  }

  /* ---------------- Cửa hàng ---------------- */
  function givesHtml(g) {
    const parts = [];
    if (g.inf) parts.push(`<span class="give"><img src="assets/ui/heart.webp" alt=""><b>∞</b><small>${fmtDur(g.inf)}</small></span>`);
    if (g.refill) parts.push(`<span class="give"><img src="assets/ui/heart.webp" alt=""><small>x${ctx.MAX_LIVES}</small></span>`);
    for (const [k, ico] of Object.entries(BOOST_ICONS)) {
      if (g[k]) parts.push(`<span class="give bst">${ico}<small>x${g[k]}</small></span>`);
    }
    return parts.join("");
  }
  function buyBtn(item) {
    const owned = item.once && meta.bought[item.id];
    return owned
      ? `<button class="buy" disabled>Đã mua</button>`
      : `<button class="buy ${meta.coins < item.price ? "poor" : ""}" data-pg="buy" data-id="${item.id}">
          <img src="assets/ui/coin.webp" alt="">${item.price}</button>`;
  }
  function showShop() {
    const claimed = meta.daily === today();
    const inf = infiniteLeft();
    const coinPill = `<div class="coin-pill" id="shop-coins"><img src="assets/ui/coin.webp" alt="">${meta.coins}</div>`;
    open("shop", "Cửa hàng", `
      <div class="shop-status">
        <span>Túi đồ: ${Object.entries(BOOST_ICONS).map(([k, i]) => `${i} <b>${meta.inv[k] || 0}</b>`).join(" · ")}</span>
        ${inf ? `<span>❤ ∞ còn <b>${fmtDur(inf)}</b></span>` : ""}
      </div>
      <div class="shop-daily">
        <img src="assets/ui/coin.webp" alt="">
        <div><b>Quà mỗi ngày</b><br><small>${claimed ? "Quay lại vào ngày mai nhé!" : `Nhận ${DAILY_COINS} xu miễn phí`}</small></div>
        <button class="buy" data-pg="daily" ${claimed ? "disabled" : ""}>${claimed ? "Đã nhận" : "Nhận"}</button>
      </div>
      <div class="shop-band orange">Ưu đãi đặc biệt</div>
      ${SHOP.special.map((it) => `
        <div class="offer orange">
          ${it.tag ? `<div class="offer-tag">${it.tag}</div>` : ""}
          <div class="offer-top"><img class="offer-art" src="assets/ui/coin.webp" alt=""><div class="gives">${givesHtml(it.gives)}</div></div>
          <div class="offer-bottom"><span>${it.name}</span>${buyBtn(it)}</div>
        </div>`).join("")}
      <div class="shop-band purple">Các gói</div>
      ${SHOP.bundles.map((it) => `
        <div class="offer ${it.theme}">
          <div class="offer-top"><img class="offer-art" src="assets/ui/bed.webp" alt=""><div class="gives">${givesHtml(it.gives)}</div></div>
          <div class="offer-bottom"><span>${it.name}</span>${buyBtn(it)}</div>
        </div>`).join("")}
      <div class="shop-band brown">Mua lẻ</div>
      <div class="singles">${SHOP.singles.map((it) => `
        <div class="single">
          <div class="single-ico">${it.icon ? `<img src="${it.icon}" alt="">` : it.emoji}</div>
          <div class="single-name">${it.name}</div>${buyBtn(it)}
        </div>`).join("")}</div>
      <p class="set-note center">Kiếm xu bằng cách thắng màn: mỗi sao = 10 xu.</p>`, coinPill);
  }

  function buy(id) {
    const item = [...SHOP.special, ...SHOP.bundles, ...SHOP.singles].find((i) => i.id === id);
    if (!item || (item.once && meta.bought[item.id])) return;
    if (item.gives.refill && ctx.lives().n >= ctx.MAX_LIVES && !infiniteLeft()) return ctx.toast("Tim đang đầy rồi!");
    if (meta.coins < item.price) {
      ctx.sfx("bump");
      return ctx.toast("Chưa đủ xu — thắng thêm màn để kiếm xu nhé!");
    }
    meta.coins -= item.price;
    const g = item.gives;
    if (g.inf) addInfinite(g.inf);
    for (const k of Object.keys(BOOST_ICONS)) if (g[k]) meta.inv[k] = (meta.inv[k] || 0) + g[k];
    if (item.once) meta.bought[item.id] = true;
    saveMeta();
    if (g.refill) ctx.setLives(ctx.MAX_LIVES);
    ctx.sfx("match");
    ctx.toast(`Đã mua ${item.name}!`);
    ctx.onChange();
    showShop();
  }

  /* ---------------- sự kiện ---------------- */
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-pg]");
    if (!b) return;
    ctx.audio();
    const act = b.dataset.pg;
    if (act === "close") close();
    else if (act === "pick") showProfile(true);
    else if (act === "avatar") {
      meta.avatar = b.dataset.cat;
      saveMeta();
      ctx.onChange();
      showProfile(false);
    } else if (act === "toggle") {
      const key = b.dataset.key;
      if (key === "sound") ctx.toggleSound();
      else if (key === "music") { meta.music = !meta.music; saveMeta(); ctx.setMusic(meta.music); }
      else if (key === "vibrate") { meta.vibrate = !meta.vibrate; saveMeta(); if (meta.vibrate) navigator.vibrate?.(40); }
      showSettings();
    } else if (act === "export") {
      const code = exportCode();
      showSettings(`<textarea class="code-box" readonly id="pg-code">${code}</textarea>
        <div class="set-actions"><button class="btn" data-pg="copy">📋 Sao chép mã</button></div>`);
    } else if (act === "copy") {
      const box = root.querySelector("#pg-code");
      box.select();
      try { await navigator.clipboard.writeText(box.value); ctx.toast("Đã sao chép mã"); }
      catch { document.execCommand("copy"); ctx.toast("Đã sao chép mã"); }
    } else if (act === "import") {
      showSettings(`<textarea class="code-box" id="pg-code" placeholder="Dán mã sao lưu (MEO1....) vào đây"></textarea>
        <div class="set-actions"><button class="btn" data-pg="restore">Khôi phục</button></div>`);
    } else if (act === "restore") {
      try {
        importCode(root.querySelector("#pg-code").value);
        ctx.toast("Đã khôi phục — đang tải lại…");
        setTimeout(() => location.reload(), 700);
      } catch (err) {
        ctx.toast("Mã không hợp lệ: " + err.message);
      }
    } else if (act === "support") ctx.showHowTo();
    else if (act === "terms") ctx.showPanel(`<h2>Điều khoản</h2>
        <p>Đây là bản demo làm cho bài tập. Mọi vật phẩm chỉ mua bằng xu kiếm trong game, không có giao dịch tiền thật.</p>
        <div class="actions"><button class="btn" data-act="close">Đóng</button></div>`);
    else if (act === "privacy") ctx.showPanel(`<h2>Quyền riêng tư</h2>
        <p>Game không thu thập hay gửi dữ liệu đi đâu. Tiến độ, xu và cài đặt chỉ nằm trong bộ nhớ trình duyệt của bạn.</p>
        <div class="actions"><button class="btn" data-act="close">Đóng</button></div>`);
    else if (act === "reset") ctx.showPanel(`<h2>Xoá tiến độ?</h2>
        <p>Sao, xu, túi đồ và thống kê sẽ mất và không khôi phục được (trừ khi bạn đã có mã sao lưu).</p>
        <div class="actions"><button class="btn secondary" data-act="close">Thôi</button>
        <button class="btn" data-act="reset-yes">Xoá</button></div>`);
    else if (act === "daily") {
      if (meta.daily === today()) return;
      meta.daily = today();
      meta.coins += DAILY_COINS;
      saveMeta();
      ctx.sfx("match");
      ctx.toast(`+${DAILY_COINS} xu!`);
      ctx.onChange();
      showShop();
    } else if (act === "buy") buy(b.dataset.id);
  });

  return { showProfile, showSettings, showShop, close, rerender, isOpen: () => !root.hidden };
}

function fmtDur(ms) {
  const m = Math.ceil(ms / 60000);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}g${String(r).padStart(2, "0")}` : `${h} giờ`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
