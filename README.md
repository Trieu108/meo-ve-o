# Mèo Về Ổ 🐾

Game puzzle "ghép 3" trên điện thoại, dựng lại cơ chế chính của **Car Match – Traffic Puzzle** (Grand Games).
Thay xe bằng mèo: chạm vào mèo đang thức để mèo đi ra khỏi bãi, lên hàng ổ 7 chỗ. Gom đủ 3 mèo cùng loại thì cả 3 chạy vào nhà mèo.

- **Chơi:** https://trieu108.github.io/meo-ve-o/ (mở trên điện thoại, có thể "Thêm vào màn hình chính")
- **Mã nguồn:** https://github.com/Trieu108/meo-ve-o
- Web thuần (HTML/CSS/JS module), không cần cài đặt, không cần build.

## Luật chơi
| | |
|---|---|
| Mèo **mở mắt** | có đường trống tới nhà (cửa ra) → chạm được |
| Mèo **đang ngủ** | bị mèo khác chặn đường → chạm sẽ lắc đầu |
| Chạm mèo thức | mèo đi theo đường ngắn nhất ra nhà rồi lên hàng ổ, đứng cạnh mèo cùng loại |
| 3 mèo cùng loại trên hàng | biến mất, giải phóng 3 chỗ |
| **Thắng** | không còn con mèo nào |
| **Thua** | hàng ổ đầy 7 chỗ mà không có bộ 3 nào (hoặc không còn con nào đi ra được) |

**5 mạng (tim):** thua một màn mất 1 tim (bấm Hoàn tác ngay ở khung thua thì được trả lại). Tim tự hồi 1 cái mỗi 5 phút (đổi ở `LIFE_REGEN_MS` trong `src/main.js`). Hết tim thì phải chờ hồi mới chơi tiếp. Chơi lại khi chưa thua không mất tim.
**Màn hình chính:** nút Chơi (tự chọn màn tiếp theo), số tim kèm đồng hồ hồi, xu, chọn màn (cúp), cách chơi (sách). Chạm vào chú mèo giữa sân để nghe meo meo. Nút sự kiện mới là chỗ giữ chỗ.
**Hồ sơ** (chạm ảnh đại diện): đổi ảnh đại diện (9 loại mèo), đổi tên, thống kê thật: thắng ngay lần đầu, tổng sao, chuỗi thắng dài nhất, màn đã qua, số mèo đã về ổ, số bộ 3 đã ghép.
**Cài đặt** (bánh răng): âm thanh, nhạc nền (tạo bằng Web Audio), rung; sao lưu tiến độ bằng mã (thay cho đăng nhập vì game không có máy chủ); hỗ trợ / cách chơi; điều khoản, quyền riêng tư; xoá tiến độ.
**Cửa hàng** (nút cửa hàng hoặc dấu + cạnh xu): chỉ dùng **xu kiếm trong game**, không có thanh toán thật. Thắng màn được 10 xu mỗi sao, mỗi ngày nhận thêm 50 xu. Mua được tim vô hạn theo thời gian, nạp đầy tim, thêm lượt Hoàn tác / Gợi ý vào túi đồ (dùng khi đã hết 3 lượt miễn phí của màn). Danh sách hàng nằm trong `SHOP` ở `src/pages.js`.
**Màn 1 có hướng dẫn:** làm tối màn hình, bàn tay chỉ vào con mèo cần chạm, kèm chữ hướng dẫn từng bước cho tới khi ghép xong bộ 3 đầu tiên.
**Thắng màn:** pháo giấy (tim, cá, dấu chân), mèo nhảy mừng và chấm 1–3 sao (3 sao nếu không dùng Hoàn tác/Gợi ý). Số sao được lưu và hiện ở menu chọn màn.

**4 booster** (mỗi màn tặng sẵn: Hoàn tác 3, các loại khác 1; hết thì dùng đồ mua trong cửa hàng):
| Booster | Phím | Tác dụng |
|---|---|---|
| ↶ Hoàn tác | Z | Lùi lại một nước (kể cả lùi một lần Xáo trộn / Nam châm). Hoàn tác ngay khi vừa thua thì được trả tim. |
| 🔀 Xáo trộn | S | Đổi chỗ các con mèo còn trên bàn. Game thử nhiều cách xáo và **dùng bộ giải chọn cách còn thắng được**. |
| ➕ Thêm ô | A | Hàng ổ thêm 1 chỗ (tối đa 1 lần/màn). Dùng được ngay ở khung thua vì đầy ổ để chơi tiếp. |
| 🧲 Nam châm | M | Hút đủ số mèo cùng loại với nhóm đang nằm trên ổ (kể cả con đang bị chặn) để ghép bộ 3. Ổ trống thì hút loại bị chặn nhiều nhất. |

Ngoài ra: **💡 Gợi ý** (H, góc trên, 3 lượt/màn, dùng bộ giải), **⟲ Chơi lại** (R), **🏠 Về màn hình chính**. Dùng bất kỳ booster nào sẽ giảm sao.

## Chạy trên máy
Game tải màn bằng `fetch`, nên phải mở qua web server chứ không mở trực tiếp file `index.html`:
```
python -m http.server 8080
```
Sau đó mở http://localhost:8080. Muốn thử trên điện thoại cùng mạng Wi-Fi thì mở `http://<IP máy tính>:8080`. Có thể vào thẳng một màn bằng `?level=3`.

## Cấu trúc
```
index.html, style.css, manifest.webmanifest
src/core.js          luật chơi thuần: đọc màn, BFS tìm mèo thức / đường ra, chèn hàng ổ, BỘ GIẢI
src/main.js          giao diện, animation, thắng/thua, hoàn tác, gợi ý, tim, màn hình chính
src/meta.js          dữ liệu người chơi: xu, túi đồ, thống kê, cài đặt, sao lưu
src/pages.js         màn Hồ sơ, Cài đặt, Cửa hàng
levels/index.json    danh sách màn (thứ tự chơi)
levels/level-0X.json dữ liệu từng màn
tools/check-levels.mjs   kiểm tra mọi màn: hợp lệ? giải được? độ khó?
tools/gen-level.mjs      sinh màn từ khuôn bản đồ theo độ khó mục tiêu
tools/slice_assets.py    cắt sprite sheet thành ảnh từng con mèo
```

## Thêm màn mới (không sửa code)
1. Tạo `levels/level-06.json`:
```json
{
  "name": "Màn 6",
  "slots": 7,
  "legend": { "O": "orange", "W": "white", "B": "black" },
  "grid": [
    "#####",
    "#OWB#",
    "#WBO#",
    "#BOW#",
    "##E##"
  ]
}
```
Có thể thêm hướng dẫn cho bất kỳ màn nào, không cần sửa code: `"tutorial": ["câu cho lần chạm 1", "câu cho lần chạm 2", …]` và `"tutorialDone": "câu hiện sau cùng"` (xem `levels/level-01.json`).

Bàn chơi **kín mèo, không có ô thừa**. Viền ngoài vẽ bằng ván gỗ (mỏng), góc bằng đá, tường bên trong là khối gỗ chia ngăn; cửa ra là khoảng hở trên viền. Nhà mèo đặt cố định bên trái hàng ổ: mỗi khi đủ 3 con cùng loại, cả 3 chạy vào nhà. Mỗi màn có trường `"difficulty"` (Dễ / Bình thường / Khá khó / Khó / Siêu khó) hiện thành nhãn màu.

`#` là tường, `.` là sàn, `E` là nhà (cửa ra), dấu cách là ô ngoài bản đồ, các chữ cái là mèo (tra trong `legend`).
Loại mèo nên dùng (dễ phân biệt): `orange white black siamese gray`; ngoài ra còn `bluegray cream fluffy calico` (tam thể không dùng trong 5 màn vì quá giống mèo cam). Muốn thêm loại mới chỉ cần đặt ảnh `assets/cats/<tên>-awake.webp` và `<tên>-asleep.webp`.
2. Thêm `"level-06.json"` vào `levels/index.json`.
3. Chạy `node tools/check-levels.mjs` để chắc chắn màn giải được.

## Công cụ kiểm tra màn (điểm cộng)
```
node tools/check-levels.mjs
```
Công cụ báo màn có giải được không, đưa ra một lời giải mẫu, và tính các chỉ số độ khó:

| Màn | Độ khó | Bố cục | Mèo | Loại | Giải được | Thắng nếu bấm bừa | Ô hàng ổ cần dùng | Trạng thái | Ngõ cụt |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Dễ | khối 3×3, cả hàng là cửa | 9 | 3 | ✓ | 100% | 3 | 205 | 0 |
| 2 | Bình thường | 4 ngăn dọc tách bởi vách gỗ | 12 | 4 | ✓ | 84.8% | 3 | 244 | 2 |
| 3 | Khá khó | phòng chữ T: 2 phòng trên + hành lang dưới | 15 | 5 | ✓ | 30.3% | 4 | 667 | 14 |
| 4 | Khó | 2 phòng + cột gỗ chắn, 2 cửa hẹp | 18 | 5 | ✓ | 22.0% | 4 | 4 015 | 145 |
| 5 | Siêu khó | mê cung, 1 cửa ở góc, mèo bên phải phải đi vòng | 21 | 5 | ✓ | 11.8% | 5 | 794 | 30 |

*Ô hàng ổ cần dùng* = số mèo nhiều nhất phải nằm trên ổ cùng lúc nếu chơi khéo nhất (bộ giải thử với 3, 4, 5… ô). Năm màn đầu giữ con số này ≤ 5/7 để màn sau còn chỗ tăng độ khó; độ khó chủ yếu đến từ bố cục và thứ tự mở đường.

**Cách hoạt động:** duyệt DFS có ghi nhớ. Nhận xét giúp thu nhỏ bài toán: mèo đã chạm đều lên hàng ổ và hàng ổ chỉ xoá theo bộ 3, nên *số mèo loại c trên hàng = (số mèo loại c đã chạm) mod 3*. Vì vậy trạng thái game chỉ là **tập mèo đã chạm**, còn hàng ổ suy ra được.

**Vì sao không đo "số bước tối thiểu":** ở thể loại này, màn nào cũng cần đúng N lần chạm (N = số mèo), nên số bước tối thiểu không phân biệt được độ khó. Thay vào đó, công cụ tính **xác suất thắng nếu chạm ngẫu nhiên một con mèo đang thức** và **số trạng thái ngõ cụt**: tỉ lệ thắng càng thấp thì càng phải suy nghĩ.

`tools/gen-level.mjs` dùng cùng bộ giải để sinh màn từ một "khuôn" bản đồ, giữ phương án có tỉ lệ thắng gần mục tiêu; tham số thứ 5 giới hạn số ô hàng ổ tối đa người chơi cần dùng (vd. `node tools/gen-level.mjs tools/templates/l5.json 5 0.12 400 5`). Nút 💡 Gợi ý trong game cũng chạy bộ giải này từ trạng thái hiện tại, theo đường **dùng ít ô hàng ổ nhất** (`leanSolve` trong `src/core.js`).

---

## Trả lời 4 câu hỏi

**1. Bạn chọn game nào, và vì sao?**
Car Match. Luật rõ ràng: tìm đường thoát (BFS trên lưới) cộng hàng chờ ghép 3. Hai phần này tách thành logic thuần được, dễ kiểm chứng bằng bộ giải trong 72 giờ. Mình đổi xe thành mèo để có chủ đề riêng: mèo thức là bấm được, mèo ngủ là bị chặn, nên người chơi đọc được trạng thái ngay mà không cần chữ.

**2. Bạn làm được gì, chưa làm được gì?**
- Đã làm: Hồ sơ / Cài đặt / Cửa hàng (xu trong game, túi đồ, tim vô hạn, quà mỗi ngày, sao lưu bằng mã); hệ thống 5 mạng tự hồi; màn hình chính; hướng dẫn tương tác ở màn 1 (khai báo trong JSON); hiệu ứng thắng màn kèm chấm sao; cơ chế đầy đủ (tìm đường, mèo đi theo đường, hàng ổ chèn cạnh mèo cùng loại, ghép 3, thắng, thua, chơi lại); 5 màn đọc từ JSON; bộ giải và bộ sinh màn; hoàn tác; gợi ý; lưu tiến độ; âm thanh; giao diện dọc cho điện thoại, có thể cài như app (PWA); bấm nhanh liên tục vẫn mượt nhờ hàng chờ lượt bấm.
- Đã làm thêm: 4 booster như game gốc (Hoàn tác, Xáo trộn có kiểm tra còn giải được, Thêm ô, Nam châm); nền vườn và tường bằng tile gỗ/đá.
- Chưa làm: đăng nhập / lưu đám mây (cần máy chủ — tạm thay bằng mã sao lưu); màn có chướng ngại đặc biệt (mèo bị khoá, ô băng…); trình chỉnh sửa màn trực quan; chưa thử trên nhiều dòng máy thật.

**3. Màn 5 khó hơn màn 1 ở chỗ nào? Tăng độ khó bằng cách nào?**
Màn 1 có 3 loại mèo. Hàng ổ 7 chỗ chứa tối đa 2×3 = 6 con lẻ nên *không thể thua*, phù hợp để làm quen. Màn 5 có 5 loại, 21 con trong một **mê cung có vách gỗ** và chỉ **một cửa ra ở góc**: mèo bên phải phải chờ mở đường vòng qua giữa, nên thứ tự lấy bị ràng buộc rất chặt (chơi khéo vẫn cần tới 5 ô hàng ổ). Người chơi phải giữ mèo lẻ trên hàng trong lúc đào đường, mà hàng chỉ có 7 chỗ. Cách tăng độ khó: (a) thêm loại mèo, (b) tăng số con, (c) thêm vách gỗ chia bãi thành ngăn/phòng/mê cung và thu hẹp cửa ra (cả hàng → hai cửa → một cửa ở góc) để thứ tự lấy mèo bị ràng buộc, (d) tách các con cùng loại ra xa nhau. Độ khó được đo khách quan bằng công cụ: tỉ lệ thắng khi bấm bừa giảm dần 100% → 85% → 30% → 22% → 12%.

**4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?**
Cho người thật chơi thử và đo xem họ thua ở đâu, sau đó chỉnh đường cong độ khó: chỉ số "bấm bừa" chưa phản ánh hết cảm giác của người chơi. Tiếp theo là thêm chướng ngại mới (mèo bị khoá cần chìa, mèo ẩn loại) và một trình chỉnh sửa màn trên web dùng chính bộ giải, để làm hàng trăm màn nhanh hơn.

## Nguồn tài nguyên
- Ảnh nền màn hình chính, nền vườn trong màn chơi, tile gỗ/đá: *(điền nguồn)*. Các nút trên ảnh là phần tử HTML thật đặt theo toạ độ ảnh, nên số liệu (sao, xu, màn tiếp theo) là số thật.
- Hình mèo, nhà, ổ, dấu chân: *(điền nguồn của bạn, ví dụ "tự tạo bằng công cụ AI …")*, cắt bằng `tools/slice_assets.py`.
- Âm thanh: tạo bằng Web Audio API ngay trong code, không dùng file ngoài.
- Không dùng code hay tài nguyên của game gốc.

## Nhật ký dùng AI
Xem [AI_LOG.md](AI_LOG.md).
