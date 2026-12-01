# PHASE 7 — Chế độ Endless + cửa hàng nâng cấp

**Mục tiêu:** Endless chơi được và tiền có chỗ tiêu.

## Cần làm
1. `src/modes/EndlessMode.ts` (tách Casual thành `src/modes/CasualMode.ts` nếu chưa tách; cả hai dùng chung PhaseSystem):
   - Vòng = Truy đuổi 60s + Áp sát 30s, lặp vô tận, không có Phase 3.
   - Tốc độ 16 m/s, +2 mỗi vòng, trần 40 m/s. Nhịp ném nhanh hơn 10%/vòng, tối thiểu 1,5s.
   - Segment: đổi biome mỗi 4 segment, không lặp trong 3 lần gần nhất, tỉ lệ độ khó 3 tăng theo số vòng.
   - Khiên CSCĐ trong Endless có hạn (20s gốc) nếu chưa dùng.
   - Kết thúc khi vấp; thành tích chính là quãng đường (m), lưu kỷ lục.
2. `src/save/Storage.ts`: một object save có version `{ version, wallet, upgrades: { csgt, cscd, vacuum }, bestScoreCasual, bestDistance, csgtIntroSeen, settings }`, có migrate khi đổi version (gộp các key `cd141.*` cũ), bọc try/catch (localStorage có thể bị chặn).
3. `src/systems/UpgradeSystem.ts`: mỗi buff 0–10 cấp, giá lên cấp n = 500000 × 1.5^(n−1) (làm tròn đến 1.000đ). Thời lượng = gốc + cấp (CSGT 5s, máy hút bụi 30s, khiên 20s). `getBuffDuration()` chỉ cộng cấp khi mode = endless.
4. Màn Nâng cấp (HTML tạm): 3 thẻ, 10 vạch cấp, thời lượng hiện tại → sau khi nâng, giá, nút Mua (disable khi thiếu tiền), dòng "Chỉ áp dụng trong Endless".
5. Menu chính: Casual, Endless, Nâng cấp, hiện số tiền trong ví. HUD Endless hiện quãng đường + số vòng thay cho đồng hồ.

## Không làm
Art, âm thanh, cutscene thật.

## Tiêu chí nghiệm thu
- [ ] Nâng CSGT lên cấp 3 → Endless buff kéo dài 8s; Casual vẫn 5s.
- [ ] Giá cấp 1/5/10 lần lượt 500.000đ / 2.531.000đ / 19.222.000đ.
- [ ] Endless vòng 13 trở đi tốc độ giữ ở 40 m/s, vẫn không có đoạn bất khả thi.
- [ ] Xóa localStorage giữa chừng không làm game crash.
