# PHASE 2 — Điều khiển xe (vuốt + bàn phím)

**Mục tiêu:** điều khiển đổi làn / nhảy / chui mượt và đúng cảm giác game mobile.

## Cần làm
1. `src/input/InputManager.ts`: chuẩn hóa thành lệnh LEFT | RIGHT | JUMP | SLIDE | TAP. Vuốt nhận khi dịch chuyển ≥ 30px hoặc vận tốc đủ nhanh, lấy hướng theo trục lớn hơn; chặn cuộn trang/zoom trên mobile. Bàn phím: mũi tên, WASD, Space.
2. Input buffer 0,15s: lệnh đến khi đang di chuyển sẽ thực hiện ngay khi được phép.
3. `src/entities/Player.ts` với state: Run, LaneChange (~0,15s, easing), Jump (~0,7s, cung parabol, cao ~1,6 m), Slide (~0,7s, hitbox thấp xuống 50%).
4. Luật: đang nhảy mà SLIDE → hủy nhảy, rơi nhanh xuống và vào Slide. Đổi làn được khi đang nhảy/chui. Ở làn ngoài cùng mà vuốt ra ngoài → xe lắc nhẹ (không thua).
5. Hitbox của Player là AABB cập nhật theo state; hiện khung khi `?debug=1`.
6. Camera bám theo làn mềm (lerp), hơi nghiêng khi đổi làn.

## Không làm
Vật cản, va chạm.

## Tiêu chí nghiệm thu
- [ ] Trên điện thoại thật: 20 lần vuốt liên tiếp không nhận sai hướng, trang không bị cuộn.
- [ ] Vuốt phải 2 lần thật nhanh từ làn trái → xe sang đúng làn phải (buffer hoạt động).
- [ ] Đang nhảy vuốt xuống → xe đáp ngay và chui.
- [ ] Hitbox debug khớp với tư thế (chui thì thấp xuống).
