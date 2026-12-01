# PHASE 9 — Cutscene in-engine + polish + deploy

**Mục tiêu:** bản phát hành, chia sẻ được qua link/QR.

## Cần làm
1. Dựng lại 7 cutscene bằng CutsceneSystem với model cáo các vai và clip P1 trong `prompts/art/A2-animations.md` (sit_drink_tea, stand_up_alert, rip_jacket, mount_bike, snatch_bag, taunt, dig_empty_trunk, fall_off, surrender, cuff, thank_bow, escape_wave…). Cảnh lột áo: ẩn mesh `outfit_cshs_jacket` đúng frame tung áo, thay bằng prop áo bay ra.
   - CS0 Lột áo (~10s): EV-CSGT dùng stop_signal → talk/show_badge → salute; quán cóc, cướp giật bao tiền tiệm tạp hóa, slow-motion CSHS giật áo khoác lộ áo cảnh sát, chữ CHIẾN DỊCH 141, đếm 3-2-1.
   - CS1 Nghỉ mệt (~1,5s, không dừng game): bong bóng thoại cướp thở dốc.
   - CS2 Đồ nghề (~5s): cướp lôi bom, súng, túi đinh; chữ PHASE 2 — ÁP SÁT.
   - CS3 Hết đạn (~4s): cốp xe trống, súng kêu tạch; chữ BẤM LIÊN TỤC!
   - CS4 Bắt gọn (~8s): húc ngã cướp, CSCĐ còng tay, trả bao tiền cho chủ tiệm.
   - CS5a Ngã xe (~2s), CS5b Tẩu thoát (~3s).

   Bỏ qua được từ lần chơi thứ 2.
2. Game feel: rung camera nhẹ khi nổ, hitstop 0,1s khi near-miss, rung điện thoại (`navigator.vibrate`) khi thua, số tiền nhảy khi nhặt.
3. Màn hướng dẫn lần đầu (3 thao tác vuốt có hình minh họa), Settings (âm thanh, chất lượng đồ họa thấp/cao, rung).
4. Chia sẻ kết quả: tạo ảnh thẻ kết quả bằng canvas (điểm, sao, tiền) + Web Share API; trang có mã QR dẫn vào game.
5. Fullscreen + khóa màn dọc khi trình duyệt cho phép; xử lý mất WebGL context (tự khôi phục hoặc báo tải lại).
6. Build production: code-split assets, service worker đơn giản (chơi lại không tải lại asset), meta Open Graph. Dockerfile nginx tĩnh hoặc cấu hình cho static hosting.

## Tiêu chí nghiệm thu
- [ ] Lighthouse mobile Performance ≥ 80.
- [ ] Chơi 10 trận liên tiếp không tăng bộ nhớ, không tụt FPS.
- [ ] Chạy đúng trên Chrome Android, Safari iOS, Chrome/Edge desktop.
- [ ] Quét QR mở thẳng vào game.
