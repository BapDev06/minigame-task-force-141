# Âm thanh & lồng tiếng — CHIẾN DỊCH 141

Game tự **quét thư mục lúc build**. Thả file `<khoá>.mp3|ogg|wav|m4a` vào đúng thư mục rồi chạy lại `npm run dev` / `npm run build`:
file thật sẽ thay cho tiếng tổng hợp (Web Audio). Thiếu file thì game vẫn chạy bằng tiếng tổng hợp.

- `src/assets/audio/sfx/` — hiệu ứng âm thanh
- `src/assets/audio/voice/` — lồng tiếng cutscene / bong bóng thoại (mã thoại = tên file)
- `src/assets/audio/music/bg.*` — thay nhạc nền mặc định `public/music/bg.mp3`

Bảng này sinh tự động bằng `npm run audio:manifest` (✅ = đã có file).

## Nhạc nền (`src/assets/audio/music/`)

| Khoá / tên file | Có file | Nội dung |
| --- | --- | --- |
| `bg` | — | Nhạc nền khi chạy (mặc định public/music/bg.mp3) |

## Hiệu ứng âm thanh (`src/assets/audio/sfx/`)

| Khoá / tên file | Có file | Nội dung |
| --- | --- | --- |
| `swipe` | — | Đổi làn (vút nhẹ) |
| `jump` | — | Nhảy |
| `slide` | — | Chui / drift |
| `money` | — | Nhặt tiền (ting) |
| `buff_csgt` | — | Nhặt buff CSGT (còi tuýt 2 nhịp) |
| `buff` | — | Nhặt buff khiên CSCĐ / máy hút bụi |
| `shield_break` | — | Khiên CSCĐ vỡ |
| `explosion` | — | Bom nổ |
| `rocket` | — | Cướp phóng cây phóng lợn |
| `crash` | — | Ngã xe / va chạm thua |
| `ram_tap` | — | Bấm húc ở Phase 3 |
| `win` | — | Bắt gọn (thắng) |
| `whoosh` | — | Lướt gió (cutscene) |
| `rev` | — | Rồ ga xe máy |
| `impact` | — | Va đập mạnh (húc ngã cướp) |
| `siren` | — | Còi hụ xe công an |
| `laugh` | — | Tên cướp cười đắc ý |
| `land` | — | Xe tiếp đất sau cú nhảy |
| `pole_crash` | — | Cột điện / công trình đổ + điện xẹt |
| `horn_brake` | — | Xe ngã tư bóp còi phanh gấp |
| `throw` | — | Cướp ném đồ |

## Lồng tiếng (`src/assets/audio/voice/`)

| Khoá / tên file | Có file | Nội dung |
| --- | --- | --- |
| `cs0_1` | — | Người đi đường: 23h đêm — Một phụ nữ đi bộ qua phố, bất ngờ bị tên cướp áp sát giật túi! |
| `cs0_2` | — | Tên cướp: Cướp!! Bà con ơi cứu tôi!! — Tên cướp rồ ga mất hút vào phố đêm! |
| `cs0_3` | — | CSHS Tổ 141: Công an từ bên lề chạy vội ra leo lên xe, rồ ga truy đuổi! |
| `csgt_intro_1` | — | CSGT Tổ 141: Để anh em CSGT mở đường cho! Cứ tăng ga bám sát nó! |
| `csgt_intro_2` | — | CSHS Tổ 141: Nhận rõ! Toàn đội tăng tốc! |
| `cs2_1` | — | Tên cướp: Liều mạng ghê! Thử né bom, phóng lợn với đinh của tao xem! |
| `cs2_2` | — | Bám sát 60 giây — né toàn bộ đồ cướp ném! |
| `cs3_1` | — | Tên cướp: Chết tiệt — cốp trống rỗng, hết sạch đạn rồi! |
| `cs3_2` | — | Hai xe lao lên đường đê vắng — BẤM LIÊN TỤC ĐỂ HÚC NGÃ CƯỚP! |
| `cs4_1` | — | CSHS húc văng xe tên cướp xuống ven đường đê! |
| `cs4_2` | — | Tổ Công Tác 141: Đoàn chi viện ập tới khống chế tên cướp! Nhiệm vụ hoàn thành! |
| `cs5a_1` | — | Cú va chạm hất văng người khỏi xe giữa phố đêm! |
| `cs5a_2` | — | Tên cướp: Haha! Chậm quá mấy chú ơi! |
| `cs5b_1` | — | Tên cướp: Haha chậm quá mấy chú ơi! Hẹn gặp lại nhé! |
| `thief_rest` | — | Tên cướp: Hộc... hộc... mệt quá! |
| `thief_rest_end` | — | Tên cướp: Á! 141 tới sát rồi! |
