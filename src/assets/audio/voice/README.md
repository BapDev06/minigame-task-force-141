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

## Danh sách file cần (0/33 đã có)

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
