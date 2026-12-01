# PHASE 4 — Cướp + khoảng cách + tiền rơi + Phase 1 (0–120s)

**Mục tiêu:** có mục tiêu để đuổi và có tiền để nhặt; Phase 1 chạy đúng kịch bản.

## Cần làm
1. `src/entities/Thief.ts`: khối màu đen + đèn hậu đỏ, luôn hiện phía trước. Khoảng cách là biến logic `gap` (mét), vị trí hiển thị suy ra từ gap. Cướp đổi làn ngẫu nhiên, không va chạm vật cản (luôn né được).
2. `src/systems/PhaseSystem.ts` + PHASE_1:
   - Tốc độ người chơi 14 → 26 m/s, tăng theo bậc mỗi 15s.
   - gap bắt đầu 150 m, không bao giờ < 30 m trong Phase 1.
   - Giây 45 và 90: cướp "nghỉ mệt" (dừng xe, bong bóng thoại thở dốc), gap rút nhanh; khi gap ≤ 30 m hoặc quá 6s thì cướp rồ ga chạy tiếp và rơi một đợt tiền dày.
   - 0–60s chọn segment city độ khó 1→2; 60–120s residential độ khó 2→3; có 1 segment cổng chào chuyển khu vực.
   - Đồng hồ đếm ngược phase, có thể pause (dùng cho cutscene/thoại sau này).
3. Tiền: spawn từ `money[]` của segment (trail = vệt tờ 10.000đ, bundle = 100.000đ, stack = 500.000đ). Thu khi chạm (hitbox rộng hơn vật cản), tờ tiền xoay + lắc lư. Đếm tiền trong lượt.
4. HUD tạm (HTML): thanh khoảng cách (icon ta ←→ icon cướp), đồng hồ + tên phase, tiền nhặt được, điểm.
5. `src/systems/ScoreSystem.ts`: 1 điểm/m, near-miss +25.
6. Kết thúc Phase 1: emit `phase:end` (Phase 6 sẽ nối tiếp). Tạm thời hiện chữ "HẾT PHASE 1".

## Không làm
Buff, Phase 2/3, cutscene.

## Tiêu chí nghiệm thu
- [ ] Trong 120s không thể đuổi kịp cướp (gap ≥ 30 m), kể cả bật bất tử debug.
- [ ] Đúng giây 45 và 90 cướp dừng, tới gần thì chạy tiếp.
- [ ] Vệt tiền nằm trên đường an toàn, không đặt trùng vật cản.
- [ ] Dây phơi đồ chỉ xuất hiện sau giây 60.
