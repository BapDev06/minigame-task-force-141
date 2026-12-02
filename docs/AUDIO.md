# Âm thanh & lồng tiếng — CHIẾN DỊCH 141

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

Game tự **quét thư mục `src/assets/audio/` lúc build**. Thả file đúng tên vào đúng thư mục rồi chạy lại `npm run dev` / `npm run build`: file thật thay cho tiếng tổng hợp (Web Audio). Thiếu file thì game vẫn chạy bình thường.

## Nhạc nền (`src/assets/audio/music/`)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `bg.mp3` | — | Nhạc nền khi chạy (mặc định public/music/bg.mp3) | Nhạc lặp (loop) liền mạch 60–180s, nhịp nhanh 120–150 BPM, không lời; âm lượng chuẩn ~ -14 LUFS |

## Hiệu ứng âm thanh (`src/assets/audio/sfx/`)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `swipe.mp3` | — | Đổi làn | Tiếng vút gió ngắn 0,1–0,2s, nhẹ |
| `jump.mp3` | — | Nhảy | Tiếng bật lò xo / rồ ga ngắn 0,2–0,3s |
| `slide.mp3` | — | Chui / drift | Tiếng rít lốp + cà kim loại 0,3–0,5s |
| `money.mp3` | — | Nhặt tiền (ting) | Tiếng 'ting' trong trẻo 0,1–0,2s; game tự nâng cao độ khi nhặt liên tiếp |
| `buff_csgt.mp3` | — | Nhặt buff CSGT | Còi tuýt CSGT 2 nhịp, 0,4–0,6s |
| `buff.mp3` | — | Nhặt buff khiên CSCĐ / máy hút bụi | Tiếng power-up sáng 0,3–0,5s |
| `shield_break.mp3` | — | Khiên CSCĐ vỡ | Tiếng kính / nhựa vỡ 0,3–0,6s |
| `explosion.mp3` | — | Bom nổ | Tiếng nổ trầm có dư âm 0,6–1,2s |
| `rocket.mp3` | — | Cướp phóng cây phóng lợn | Tiếng vút xé gió mạnh 0,3–0,6s |
| `crash.mp3` | — | Ngã xe / va chạm thua | Tiếng xe đổ, kim loại cà đường 0,8–1,5s |
| `ram_tap.mp3` | — | Bấm húc ở Phase 3 | Tiếng 'cộp' va đập ngắn 0,05–0,15s (phát rất dày) |
| `win.mp3` | — | Bắt gọn (thắng) | Nhạc chiến thắng ngắn 1–2s |
| `whoosh.mp3` | — | Lướt gió (cutscene) | Tiếng gió lướt qua camera 0,3–0,6s |
| `rev.mp3` | — | Rồ ga xe máy | Tiếng xe số rồ ga 0,6–1,2s |
| `impact.mp3` | — | Va đập mạnh (húc ngã cướp) | Tiếng va chạm trầm mạnh 0,3–0,6s |
| `siren.mp3` | — | Còi hụ xe công an | Còi hụ 2 tông 0,7–1,5s (có thể lặp) |
| `laugh.mp3` | — | Tên cướp cười đắc ý | Giọng nam cười khẩy 'há há' 0,5–1s |
| `land.mp3` | — | Xe tiếp đất sau cú nhảy | Tiếng 'bịch' giảm xóc 0,15–0,3s |
| `pole_crash.mp3` | — | Cột điện / công trình đổ + điện xẹt | Tiếng gãy đổ + chập điện xẹt xẹt 0,8–1,5s |
| `horn_brake.mp3` | — | Xe ngã tư bóp còi phanh gấp | Còi ô tô + phanh rít 0,6–1s |
| `throw.mp3` | — | Cướp quăng đồ | Tiếng vung tay + vật bay vút 0,2–0,4s |
| `ui_click.mp3` | — | Bấm nút giao diện | Tiếng 'pop' nhẹ 0,05–0,1s |
| `tick.mp3` | — | Số chạy ở màn kết quả | Tiếng 'tích' rất ngắn 0,03–0,06s (phát liên tục) |
| `stamp.mp3` | — | Đóng dấu NỘP KHO BẠC | Tiếng đóng dấu 'cộp' chắc 0,2–0,4s |
| `rain.mp3` | — | Mưa (lặp) | Tiếng mưa rơi lặp liền mạch 10–30s |
| `thunder.mp3` | — | Sấm sét | Tiếng sấm rền 1,5–3s |

## Lồng tiếng (`src/assets/audio/voice/`)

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
