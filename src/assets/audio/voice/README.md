# Lồng tiếng (`src/assets/audio/voice/`)

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

- Lồng tiếng cho phụ đề cutscene và bong bóng thoại. Tên file = mã thoại, ví dụ `cs0_1.mp3`.
- Mã cutscene tự sinh theo thứ tự shot: `<mã cutscene>_<số thứ tự shot>`. Câu thoại trong bảng là chữ đang hiện trên màn hình — đọc đúng nội dung đó.
- Khi đang phát lồng tiếng, nhạc nền tự vặn nhỏ.

## Định dạng khuyên dùng

- Mono, 44,1 kHz, MP3 96–128 kbps
- Thu khô (ít vang), cắt sát đầu/cuối
- Độ dài nên khớp thời gian đọc câu (khoảng 1s cho mỗi 15 ký tự)
- Định dạng nhận: `.mp3`, `.ogg`, `.wav`, `.m4a`

## Danh sách file cần (0/16 đã có)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `cs0_1.mp3` | — | Người đi đường: 23h đêm — Một phụ nữ đi bộ qua phố, bất ngờ bị tên cướp áp sát giật túi! | Giọng dẫn truyện trầm, hồi hộp |
| `cs0_2.mp3` | — | Tên cướp: Cướp!! Bà con ơi cứu tôi!! — Tên cướp rồ ga mất hút vào phố đêm! | Nạn nhân hốt hoảng kêu cứu |
| `cs0_3.mp3` | — | CSHS Tổ 141: Công an từ bên lề chạy vội ra leo lên xe, rồ ga truy đuổi! | Giọng nam dứt khoát, khẩn trương |
| `csgt_intro_1.mp3` | — | CSGT Tổ 141: Để anh em CSGT mở đường cho! Cứ tăng ga bám sát nó! | Giọng CSGT hào sảng, có tiếng còi nền càng tốt |
| `csgt_intro_2.mp3` | — | CSHS Tổ 141: Nhận rõ! Toàn đội tăng tốc! | Giọng nam dứt khoát |
| `cs2_1.mp3` | — | Tên cướp: Liều mạng ghê! Thử né bom, phóng lợn với đinh của tao xem! | Giọng cướp thách thức, cười khẩy |
| `cs2_2.mp3` | — | Bám sát 60 giây — né toàn bộ đồ cướp ném! | Giọng dẫn truyện |
| `cs3_1.mp3` | — | Tên cướp: Chết tiệt — cốp trống rỗng, hết sạch đạn rồi! | Giọng cướp hoảng hốt |
| `cs3_2.mp3` | — | Hai xe lao lên đường đê vắng — BẤM LIÊN TỤC ĐỂ HÚC NGÃ CƯỚP! | Giọng dẫn truyện gấp gáp |
| `cs4_1.mp3` | — | CSHS húc văng xe tên cướp xuống ven đường đê! | Giọng dẫn truyện cao trào |
| `cs4_2.mp3` | — | Tổ Công Tác 141: Đoàn chi viện ập tới khống chế tên cướp! Nhiệm vụ hoàn thành! | Giọng nam hào hứng |
| `cs5a_1.mp3` | — | Cú va chạm hất văng người khỏi xe giữa phố đêm! | Giọng dẫn truyện tiếc nuối |
| `cs5a_2.mp3` | — | Tên cướp: Haha! Chậm quá mấy chú ơi! | Giọng cướp chế giễu |
| `cs5b_1.mp3` | — | Tên cướp: Haha chậm quá mấy chú ơi! Hẹn gặp lại nhé! | Giọng cướp chế giễu, xa dần |
| `thief_rest.mp3` | — | Tên cướp: Hộc... hộc... mệt quá! | Thở dốc, mệt mỏi |
| `thief_rest_end.mp3` | — | Tên cướp: Á! 141 tới sát rồi! | Hốt hoảng |
