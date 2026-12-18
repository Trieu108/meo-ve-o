# Nhật ký dùng AI

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
|---|---|---|---|
| Phân tích luật & lập kế hoạch | Claude Code | Rút luật từ ảnh chụp game gốc (xe "có mắt" = có đường ra, hàng 7 chỗ, chèn cạnh xe cùng màu); đề xuất web thuần, tách `core.js` / `main.js`, màn dạng JSON | Chơi thử game gốc để kiểm lại luật; yêu cầu thay xe bằng mèo và chạy tốt trên điện thoại |
| Tạo hình mèo & đồ vật | ChatGPT (tạo ảnh) | Vẽ sprite sheet các loại mèo (thức/ngủ), nhà, ổ, tile gỗ/đá, nền vườn, ảnh màn hình chính | Mô tả phong cách và tạo lại vài lần cho đồng bộ; các vật trong sheet dính nhau nên phải cắt lại bằng script |
| Cắt sprite & tile | Claude Code | Viết `tools/slice_assets.py` (tách theo vùng alpha; tile đo toạ độ tay vì các tấm dính nhau) | Lần đầu nhóm nhầm 2 vật dính nhau → bỏ bước "nở" vùng ở hàng đồ vật |
| Logic tìm đường & hàng ổ | Claude Code | BFS tìm mèo thức và đường ra; chèn mèo cạnh con cùng loại; đủ 3 thì ghép | — |
| Bộ giải màn (bonus) | Claude Code | DFS có ghi nhớ; nhận ra hàng ổ = (số đã lấy mod 3) nên trạng thái chỉ là tập mèo đã lấy | Đổi thước đo từ "số bước tối thiểu" (luôn = số mèo, vô nghĩa) sang "tỉ lệ thắng khi bấm bừa" và "số ô hàng ổ cần dùng" |
| Sinh & cân độ khó 5 màn | Claude Code | `gen-level.mjs` sinh màu theo tỉ lệ thắng mục tiêu và giới hạn số ô; 5 bố cục khác nhau (khối → ngăn → chữ T → 2 cửa → mê cung) | Màn 2 bản đầu khó hơn màn 3; màn 4–5 phải lấp gần đầy 7 ô → yêu cầu sinh lại (cần tối đa 4–5 ô) |
| Animation & giao diện điện thoại | Claude Code | Mèo đi theo đường rồi bay vào ổ, bộ 3 chạy vào nhà mèo, layout dọc co giãn | Hiệu ứng giật: mèo mới trượt từ góc nhà sang ô → yêu cầu sửa |
| Lỗi bấm nhanh | Claude Code | Test tự động phát hiện lượt bấm bị mất khi ổ đầy lúc có mèo đang bay → thêm hàng chờ | Bản sửa đầu vẫn sai thứ tự lượt bấm, phải sửa lần 2 |
| Hướng dẫn màn 1 & hiệu ứng thắng | Claude Code | Hướng dẫn lấy từ trường `tutorial` trong JSON; pháo giấy + chấm sao + thưởng xu | Pháo giấy bị khung thắng che, chữ hướng dẫn đè khay trên màn hình thấp → chỉnh lại |
| Màn hình chính | Claude Code | Đặt nút HTML thật lên ảnh nền theo toạ độ ảnh (xu, tim, màn tiếp theo là số thật) | Ảnh có chữ vẽ chết ("Level 6", "1020") phải phủ lên; nút cúp phải khoá lại |
| Tim, Hồ sơ, Cài đặt, Cửa hàng | Claude Code | 5 tim tự hồi; `meta.js` (xu, túi đồ, thống kê) và `pages.js`; cửa hàng chỉ dùng xu trong game; sao lưu bằng mã | Ô booster trong cửa hàng bị phình vì trùng tên class → đổi tên |
| 4 booster | Claude Code | Hoàn tác, Xáo trộn (bộ giải xác nhận còn thắng), Thêm ô (cứu được khi vừa thua), Nam châm | Đưa ảnh mẫu 4 nút và mô tả tác dụng từng nút |
| Bàn chơi, tường & nền | Claude Code | Bàn kín mèo, viền ván gỗ + góc đá + vách khối gỗ, nền vườn | Nhận xét còn nhiều ô trống thừa, tường lệch → yêu cầu làm gọn và xếp ván đối xứng |
| Phân biệt loại mèo | Claude Code | Thử đĩa màu dưới mỗi con mèo | Không thích đĩa màu → bỏ hẳn mèo tam thể (quá giống mèo cam), sinh lại màn 5 |
| README & kiểm thử | Claude Code | Viết README trả lời 4 câu; test tự động chơi hết 5 màn và từng booster trong trình duyệt | Đọc lại README, kiểm tra các con số độ khó và nội dung 4 câu trả lời |
