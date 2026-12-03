# Hiệu ứng âm thanh (`src/assets/audio/sfx/`)

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

- Mỗi file thay 1 tiếng tổng hợp của game. Tên file = khoá (không phân biệt hoa thường), ví dụ `money.mp3`, `crash.ogg`.
- Khoá nào chưa có file thì game vẫn phát tiếng tổng hợp sẵn có.

## Định dạng khuyên dùng

- Mono hoặc stereo, 44,1 kHz; MP3/OGG cho nhẹ
- Cắt sát đầu (không khoảng lặng ở đầu file) để phát tức thì
- Chuẩn hoá đỉnh khoảng -1 dBFS; file ngắn nên < 100 KB
- Định dạng nhận: `.mp3`, `.ogg`, `.wav`, `.m4a`

## Danh sách file cần (28/30 đã có)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `swipe.mp3` | ✅ swipe.mp3 | Đổi làn | Tiếng vút gió ngắn 0,1–0,2s, nhẹ |
| `jump.mp3` | ✅ jump.mp3 | Nhảy | Tiếng bật lò xo / rồ ga ngắn 0,2–0,3s |
| `slide.mp3` | ✅ slide.mp3 | Chui / drift | Tiếng rít lốp + cà kim loại 0,3–0,5s |
| `money.mp3` | ✅ money.mp3 | Nhặt tiền (ting) | Tiếng 'ting' trong trẻo 0,1–0,2s; game tự nâng cao độ khi nhặt liên tiếp |
| `buff_csgt.mp3` | ✅ buff_csgt.mp3 | Nhặt buff CSGT | Còi tuýt CSGT 2 nhịp, 0,4–0,6s |
| `buff.mp3` | ✅ buff.mp3 | Nhặt buff khiên CSCĐ / máy hút bụi | Tiếng power-up sáng 0,3–0,5s |
| `shield_break.mp3` | ✅ shield_break.mp3 | Khiên CSCĐ vỡ | Tiếng kính / nhựa vỡ 0,3–0,6s |
| `explosion.mp3` | ✅ explosion.mp3 | Bom nổ | Tiếng nổ trầm có dư âm 0,6–1,2s |
| `rocket.mp3` | ✅ rocket.mp3 | Cướp phóng cây phóng lợn | Tiếng vút xé gió mạnh 0,3–0,6s |
| `crash.mp3` | ✅ crash.mp3 | Ngã xe / va chạm thua | Tiếng xe đổ, kim loại cà đường 0,8–1,5s |
| `ram_tap.mp3` | ✅ ram_tap.mp3 | Bấm húc ở Phase 3 | Tiếng 'cộp' va đập ngắn 0,05–0,15s (phát rất dày) |
| `win.mp3` | ✅ win.mp3 | Bắt gọn (thắng) | Nhạc chiến thắng ngắn 1–2s |
| `whoosh.mp3` | ✅ whoosh.mp3 | Lướt gió (cutscene) | Tiếng gió lướt qua camera 0,3–0,6s |
| `rev.mp3` | ✅ rev.mp3 | Rồ ga xe máy | Tiếng xe số rồ ga 0,6–1,2s |
| `impact.mp3` | ✅ impact.mp3 | Va đập mạnh (húc ngã cướp) | Tiếng va chạm trầm mạnh 0,3–0,6s |
| `siren.mp3` | ✅ siren.mp3 | Còi hụ xe công an | Còi hụ 2 tông 0,7–1,5s (có thể lặp) |
| `laugh.mp3` | ✅ laugh.mp3 | Tên cướp cười đắc ý | Giọng nam cười khẩy 'há há' 0,5–1s |
| `land.mp3` | — | Xe tiếp đất sau cú nhảy | Tiếng 'bịch' giảm xóc 0,15–0,3s |
| `pole_crash.mp3` | ✅ pole_crash.mp3 | Cột điện / công trình đổ + điện xẹt | Tiếng gãy đổ + chập điện xẹt xẹt 0,8–1,5s |
| `horn_brake.mp3` | — | Xe ngã tư bóp còi phanh gấp | Còi ô tô + phanh rít 0,6–1s |
| `throw.mp3` | ✅ throw.mp3 | Cướp quăng đồ | Tiếng vung tay + vật bay vút 0,2–0,4s |
| `ui_click.mp3` | ✅ ui_click.mp3 | Bấm nút giao diện | Tiếng 'pop' nhẹ 0,05–0,1s |
| `tick.mp3` | ✅ tick.mp3 | Số chạy ở màn kết quả | Tiếng 'tích' rất ngắn 0,03–0,06s (phát liên tục) |
| `stamp.mp3` | ✅ stamp.mp3 | Đóng dấu NỘP KHO BẠC | Tiếng đóng dấu 'cộp' chắc 0,2–0,4s |
| `rain.mp3` | ✅ rain.mp3 | Mưa (lặp) | Tiếng mưa rơi lặp liền mạch 10–30s |
| `thunder.mp3` | ✅ thunder.mp3 | Sấm sét | Tiếng sấm rền 1,5–3s |
| `baton_hit.mp3` | ✅ baton_hit.mp3 | Gậy baton đánh trúng tên cướp (Phase 3, mỗi lần chạm) | 0,1–0,25s, tiếng "bốp" đanh gọn |
| `screech.mp3` | ✅ screech.mp3 | Lốp xe rít khi trượt ngang ở cảnh kết | 1–2s, rít cao rồi tắt dần |
| `dog_bark.mp3` | ✅ dog_bark.mp3 | Chó sủa khi bị cướp bế đi (cảnh mở đầu cướp chó) | 0,5–1s, 2–3 tiếng gâu gâu hốt hoảng |
| `gunshot.mp3` | ✅ gunshot.mp3 | Tên cướp bắn 1 loạt súng ngắn (Phase 2) | 0,3–0,5s, 3 phát nổ đanh liên tiếp |
