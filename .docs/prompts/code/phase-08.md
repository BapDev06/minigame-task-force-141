# PHASE 8 — Art pass: model, ánh sáng đêm, UI thật, âm thanh

**Mục tiêu:** game nhìn và nghe ra "đêm phố Việt Nam", vẫn giữ 60fps trên điện thoại tầm trung.

**Đầu vào:** `design/tokens.css` (đã cập nhật theo D0), ảnh các màn trong `design/screens/` (D1–D8), model `.glb` trong `src/assets/models/`. Thiếu cái nào thì giữ placeholder và ghi vào PROGRESS.md.

## Cần làm
1. `src/assets/AssetLoader.ts`: GLTFLoader + DRACO/Meshopt, màn loading có % tiến độ. Mỗi loại entity có hàm tạo mesh từ model, giữ nguyên hitbox đã cân bằng (KHÔNG lấy hitbox từ bounding box của model).
2. Nhân vật cáo và xe đã làm ở Phase 8a — không đụng lại. Model cần thêm ở phase này: các vật cản Phase 3, đồ ném Phase 6, tờ tiền 3 mệnh giá, 3 icon buff 3D.
3. Trang trí theo biome (InstancedMesh, không va chạm): city — biển hiệu LED, cột đèn, nhà phố ống, xe buýt đậu; residential — hẻm, nhà thấp, dây điện chằng chịt, quán cóc; đường đê — ruộng, trăng.
4. Ánh sáng đêm rẻ tiền: emissive cho biển hiệu/đèn, fake light cone đèn pha bằng mesh trong suốt, fog xanh tím, không dùng shadow map động (dùng blob shadow). Bloom nhẹ chỉ khi thiết bị đủ mạnh (có setting tắt).
5. VFX: tiền bay lả tả từ bao cướp, vệt sáng khi nhặt, khói nổ bom, tia laser, vạch tốc độ khi Dọn đường, vỡ khiên.
6. UI: chuyển HUD/menu/nâng cấp/hộp thoại/kết quả sang thiết kế D1–D8, dùng CSS variables từ `design/tokens.css`. Font tự host qua `@fontsource/anton-sc` (tiêu đề, số HUD) và `@fontsource-variable/playpen-sans` (nội dung, UI, thoại), import từ `design/tokens.css` (unicode-range nên trình duyệt chỉ tải subset latin + vietnamese cần dùng). Số đồng hồ/tiền dùng `font-variant-numeric: tabular-nums`.
7. Âm thanh (Web Audio, tải lazy): tiếng xe số theo tốc độ, còi CSGT, tiền "ting", nổ bom, nhạc nền đổi theo phase; nút tắt tiếng; chỉ phát sau tương tác đầu tiên.

## Không làm
Cutscene thật (Phase 9), thay đổi luật/cân bằng.

## Tiêu chí nghiệm thu
- [ ] Draw calls < 150, bộ assets nén < 15 MB, tải lần đầu < 5s trên 4G.
- [ ] 60fps ổn định trên một điện thoại Android tầm trung (ghi model máy đã test).
- [ ] Cảm giác va chạm không đổi so với prototype (hitbox giữ nguyên).
- [ ] Toàn bộ chữ tiếng Việt hiển thị đúng dấu với Anton SC và Playpen Sans, không rơi về font hệ thống.
