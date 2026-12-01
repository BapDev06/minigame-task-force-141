# PHASE 5 — Buff CSGT, khiên CSCĐ, máy hút bụi + thoại CSGT lần đầu

**Mục tiêu:** đủ 3 buff với luật chồng buff đúng GDD.

## Cần làm
1. `src/systems/BuffSystem.ts`: quản lý buff đang chạy, thời lượng lấy từ `getBuffDuration(buff, mode, upgradeLevel)` — Casual luôn level 0 (Phase 7 mới nối nâng cấp).
2. Spawn buff vào `buffSlots` của segment theo tỉ lệ: CSGT 1–2 lần mỗi phase, CSCĐ ~1 lần/30–40s, máy hút bụi ~1 lần/60s. Dùng bộ đếm "pity" thay vì random thuần để tần suất ổn định.
3. CSGT "Dọn đường": 5s tốc x1,5, bất tử, mọi vật cản trong tầm bị đẩy trượt sang lề (tween), gap giảm nhanh (~40 m suốt buff), hai hàng khối vàng (CSGT) dọc hai bên. Hết buff: thêm 1s bất tử, hết tăng tốc.
4. CSCĐ "Hộ tống": tối đa 1 khiên, một khối xanh chạy kèm sau. Lần vấp kế tiếp: vật cản vỡ, khiên mất, bất tử nhấp nháy 1,5s. Nhặt khiên khi đã có → +100.000đ. Đang Dọn đường thì khiên không bị tiêu hao.
5. Máy hút bụi: 30s, hút mọi tiền trong bán kính 15 m ở cả 3 làn (tiền bay về phía xe).
6. Nhặt lại buff đang chạy → reset đủ thời lượng. HUD hiện icon + đồng hồ đếm lùi từng buff.
7. `src/ui/Dialogue.ts` + sự kiện EV-CSGT: lần đầu nhặt CSGT trên máy (localStorage key `cd141.csgtIntroSeen`) → pause game + đồng hồ, hộp thoại 3 câu trong 10s:
   - CSGT: "Anh kia! Chạy gì mà nhanh dữ vậy?"
   - CSHS: "Cảnh sát hình sự, tổ 141! Đang truy đuổi tên cướp phía trước!"
   - CSGT: "Rõ! Anh em, dọn đường!"

   Xong thì resume và buff bắt đầu. Các lần sau chỉ hiện toast "Dọn đường cho anh!" 1s, không dừng game.

## Không làm
Nâng cấp, Phase 2/3.

## Tiêu chí nghiệm thu
- [ ] Trong Dọn đường đâm thẳng vẫn không thua; ngay sau khi hết có 1s an toàn.
- [ ] Khiên đỡ đúng 1 lần, lần thứ hai thua.
- [ ] Xoá localStorage → thoại hiện lại; không xoá → trận sau không hiện. Đồng hồ phase đứng yên suốt 10s thoại.
- [ ] 3 lượt chơi Phase 1 liên tiếp, mỗi lượt gặp đủ cả 3 loại buff.
