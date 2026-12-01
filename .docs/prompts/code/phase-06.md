# PHASE 6 — Áp sát + Hạ gục + thắng/thua + cutscene placeholder → trọn vòng Casual

**Mục tiêu:** chơi được nguyên trận 190s từ màn hình chính đến bảng kết quả. Hết phase này là bản **prototype** để playtest cân bằng.

## Cần làm
1. PHASE_2 (60s): tốc độ cố định 28 m/s, gap 12–20 m, camera kéo gần. Segment xen kẽ city/residential mỗi 2 segment, giảm 50% xe cộ.
2. `src/entities/Projectile.ts` + cướp ném đồ, nhịp mỗi 4s (0–30s) → mỗi 2,5s (30–60s), 10s cuối có đợt 2 món liên tiếp:
   - `bomb`: vòng đỏ nhấp nháy trên làn 1,2s rồi nổ (đổi làn để né)
   - `gun`: tia laser đỏ dọc 1 làn 1,0s rồi bắn (đổi làn)
   - `nails`: đinh rải ngang 1–2 làn (nhảy)
   - `crate`: két bia lăn theo làn (nhảy hoặc đổi làn)

   Luôn chừa ít nhất 1 làn an toàn. Né thành công +50 điểm. CSGT quét sạch đồ ném; khiên chặn được bom/đạn.
3. PHASE_3 (10s): đoạn đường đê riêng không vật cản, tắt vuốt, bật TAP. Thanh húc 30 nấc, mỗi tap +1, ngừng bấm tụt 2 nấc/giây. Đầy → Win; hết giờ → thua "Tẩu thoát". Xe người chơi nhích lên húc đuôi xe cướp theo % thanh.
4. `src/systems/CutsceneSystem.ts`: hàng đợi cutscene dạng dữ liệu (camera path + text overlay + thời lượng), bỏ qua được bằng 1 chạm từ lần chơi thứ 2. Placeholder: CS0 Lột áo, CS2 Đồ nghề, CS3 Hết đạn, CS4 Bắt gọn, CS5a Ngã xe, CS5b Tẩu thoát (chữ + camera di chuyển đơn giản là đủ). Mọi cutscene pause đồng hồ 190s.
5. Điểm: bonus cuối Phase 1 = (150 − gap) × 10; bonus bắt gọn = 1.000 + 100 × giây còn thừa + 1.000.000đ vào tiền; không dùng khiên ×1,2; sao: 1 = bắt được, 2 = còn ≥ 3s ở Phase 3, 3 = 2 sao + không dùng khiên.
6. Màn hình tạm: Menu (Casual), Bảng kết quả (thắng/thua, điểm, sao, tiền nhặt, Chơi lại).
7. Lưu ví tiền vào localStorage (`cd141.wallet`) kể cả khi thua.

## Không làm
Endless, nâng cấp, art thật.

## Tiêu chí nghiệm thu
- [ ] Bấm giờ thật: từ lúc hết CS0 đến CS4 đúng 190s gameplay (trừ thời gian cutscene/thoại).
- [ ] Mọi đồ ném đều có cảnh báo trước và luôn né được.
- [ ] Bấm 30 lần trong 10s thắng; 3 lần/giây vẫn thắng, 2 lần/giây thì thua (kiểm tra cân bằng).
- [ ] `?debug=1` nhấn 1/2/3 nhảy thẳng tới phase tương ứng.
- [ ] Tiền trong ví còn sau khi tải lại trang.

Sau phase này: viết README mục "Cách playtest" và danh sách con số nên chỉnh trong `config.ts`.
