# Âm thanh & lồng tiếng — CHIẾN DỊCH 141

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

Game tự **quét thư mục `src/assets/audio/` lúc build**. Thả file đúng tên vào đúng thư mục rồi chạy lại `npm run dev` / `npm run build`: file thật thay cho tiếng tổng hợp (Web Audio). Thiếu file thì game vẫn chạy bình thường.

## Nhạc nền (`src/assets/audio/music/`)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `bg.mp3` | — | Nhạc nền chung (dự phòng cho phase1/2/3 khi thiếu file riêng; mặc định public/music/bg.mp3) | Lặp liền mạch 60–180s, 120–150 BPM, không lời |
| `menu.mp3` | ✅ menu.mp3 | Nhạc menu chính (thiếu thì menu im lặng) | Lặp, chill phố đêm, nhẹ nhàng 80–100 BPM |
| `intro.mp3` | ✅ intro.mp3 | Nhạc cảnh mở đầu (cướp giật → công an xuất kích); thiếu thì im lặng | Hồi hộp, dồn dập dần, 20–40s (lặp được) |
| `phase1.mp3` | — | Nhạc Truy đuổi (Phase 1 / Endless truy đuổi); thiếu thì dùng bg | Lặp, năng động 130–150 BPM |
| `phase2.mp3` | ✅ phase2.mp3 | Nhạc Áp sát (Phase 2 / Endless áp sát, cướp ném đồ); thiếu thì dùng bg | Lặp, căng thẳng hơn, trống mạnh |
| `phase3.mp3` | ✅ phase3.mp3 | Nhạc Hạ gục (Phase 3, bấm liên tục); thiếu thì dùng bg | Lặp, cao trào, rất nhanh |
| `crash_slowmo.mp3` | ✅ crash_slowmo.mp3 | Đoạn nhạc lúc té xe slow-motion (phát 1 lần) | Ngắn 2–4s, chậm, trầm, có tiếng vang |
| `ending.mp3` | ✅ ending.mp3 | Nhạc cảnh kết khi thắng (cướp ngã xe → bắt gọn → trả đồ → quầy MPC); thiếu thì phát nhạc thắng ngay từ đầu cảnh | Lặp được, 20–40s, hào hùng rồi vui tươi, hợp không khí phố đêm |
| `win.mp3` | ✅ win.mp3 | Nhạc thắng / bắt gọn (phát 1 lần; có ending thì phát ở màn kết quả) | 5–15s, hào hùng, kết thúc rõ |
| `lose.mp3` | — | Nhạc thua / cướp tẩu thoát (phát 1 lần) | 3–8s, buồn, hài hước nhẹ |

## Hiệu ứng âm thanh (`src/assets/audio/sfx/`)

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

## Lồng tiếng (`src/assets/audio/voice/`)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `cs0_intro.mp3` | — | 23 giờ. Phố đêm vẫn tấp nập xe cộ... | Giọng dẫn truyện trầm, chậm |
| `cs0_purse_1.mp3` | — | Cô Lan: Vừa rút tiền xong, cô Lan ôm chặt chiếc ví đỏ đi bộ về nhà... | Dẫn truyện nhẹ nhàng |
| `cs0_purse_2.mp3` | — | Cô Lan: Cướp!! Nó giật mất ví tiền của tôi rồi! | Phụ nữ hốt hoảng kêu cứu |
| `cs0_backpack_1.mp3` | — | Sinh viên ĐH Mở: Tan lớp đêm ở Trường ĐH Mở, cậu sinh viên đeo balo laptop vừa ra cổng vừa nghĩ đồ án... | Dẫn truyện |
| `cs0_backpack_2.mp3` | — | Sinh viên ĐH Mở: Á! Balo của em! Cả đồ án trong đó! | Nam trẻ hoảng hốt |
| `cs0_pipe_1.mp3` | — | Ông Bảy: Ông Bảy rít một hơi điếu cày dát vàng, khoe khắp cả phố... | Dẫn truyện hài hước |
| `cs0_pipe_2.mp3` | — | Ông Bảy: Trời ơi! Cái điếu cày vàng của tui!! | Giọng ông già miền Nam, tiếc của |
| `cs0_dog_1.mp3` | — | Anh Tú: Anh Tú dắt "cậu Vàng" đi dạo một vòng sau bữa tối... | Dẫn truyện |
| `cs0_dog_2.mp3` | — | Anh Tú: Cậu Vàng ơi!! Nó bắt mất chó của tôi rồi! | Nam hốt hoảng, có tiếng chó sủa càng tốt |
| `cs0_phone_1.mp3` | — | Chị Hoa: Chị Hoa vừa đi vừa lướt chiếc điện thoại mới mua... | Dẫn truyện |
| `cs0_phone_2.mp3` | — | Chị Hoa: Điện thoại của tôi! Cướp! Cướp! | Nữ hốt hoảng |
| `cs0_thief.mp3` | — | Tên cướp: Haha! Ngon rồi, chạy thôi! | Giọng cướp đắc ý, có tiếng rồ ga |
| `cs0_police.mp3` | — | CSHS Tổ 141: Có cướp! Tổ 141 xuất kích! | Giọng nam dứt khoát |
| `cs0_chase.mp3` | — | Rồ ga lao ra đường lớn, bám theo tên cướp! | Dẫn truyện gấp gáp |
| `cs4_1.mp3` | — | Bám sát đuôi — CSHS húc mạnh vào hông xe tên cướp! | Dẫn truyện cao trào |
| `cs4_2.mp3` | — | Cả hai xe trượt ngang, tóe lửa trên mặt đường! | Dẫn truyện |
| `cs4_cinema.mp3` | — | Người xem (cảnh kết): Wow... ABSOLUTE CINEMA!! | Thán phục, há hốc, kéo dài chữ wow |
| `cs4_pole.mp3` | — | Tên cướp (kết ngập nước): Trượt nước... ôm luôn cột điện... sao ở đâu mà nhiều thế... | Giọng choáng váng, lè nhè |
| `cs4_3.mp3` | — | Lao thẳng vào! | Hô lớn |
| `cs4_4.mp3` | — | Tổ Công Tác 141: Tên cướp nằm gục — chi viện ập tới khống chế, còng tay đưa về đồn! | Giọng nam hào hứng |
| `cs4_5.mp3` | — | CSHS Tổ 141: Ơ... trong túi nó rơi ra PHIẾU THƯỞNG 4.000Đ của gian hàng MPC! | Ngạc nhiên, hài hước |
| `cs4_6.mp3` | — | Cô bán bánh tráng: Phiếu thưởng MPC hả? Gửi anh 4.000đ tiền thưởng kèm bánh tráng trộn nóng hổi luôn nha anh công an ơi! | Giọng cô bán hàng vui vẻ |
| `csgt_intro_1.mp3` | — | CSGT Tổ 141: Để anh em CSGT mở đường cho! Cứ tăng ga bám sát nó! | Giọng CSGT hào sảng, có tiếng còi nền càng tốt |
| `csgt_intro_2.mp3` | — | CSHS Tổ 141: Nhận rõ! Toàn đội tăng tốc! | Giọng nam dứt khoát |
| `cs2_1.mp3` | — | Tên cướp: Liều mạng ghê! Thử né bom, phóng lợn với đinh của tao xem! | Giọng cướp thách thức, cười khẩy |
| `cs2_2.mp3` | — | Bám sát 60 giây — né toàn bộ đồ cướp ném! | Giọng dẫn truyện |
| `cs3_1.mp3` | — | Tên cướp: Chết tiệt — cốp trống rỗng, hết sạch đạn rồi! | Giọng cướp hoảng hốt |
| `cs3_2.mp3` | — | Hai xe lao lên đường đê vắng — BẤM LIÊN TỤC ĐỂ HÚC NGÃ CƯỚP! | Giọng dẫn truyện gấp gáp |
| `cs5a_1.mp3` | — | Cú va chạm hất văng người khỏi xe giữa phố đêm! | Giọng dẫn truyện tiếc nuối |
| `cs5a_2.mp3` | — | Tên cướp: Haha! Chậm quá mấy chú ơi! | Giọng cướp chế giễu |
| `cs5b_1.mp3` | — | Tên cướp: Haha chậm quá mấy chú ơi! Hẹn gặp lại nhé! | Giọng cướp chế giễu, xa dần |
| `thief_rest.mp3` | — | Tên cướp: Hộc... hộc... mệt quá! | Thở dốc, mệt mỏi |
| `thief_rest_end.mp3` | — | Tên cướp: Á! 141 tới sát rồi! | Hốt hoảng |
