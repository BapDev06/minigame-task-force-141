# Nhạc nền (`src/assets/audio/music/`)

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

- Đặt file `bg.mp3` (hoặc .ogg/.wav/.m4a) ở đây để thay nhạc nền mặc định `public/music/bg.mp3`.
- Nhạc chỉ bắt đầu khi vào chạy (sau cảnh mở đầu), tự vặn nhỏ khi có cutscene / lồng tiếng.

## Định dạng khuyên dùng

- Lặp liền mạch (điểm cuối nối khớp điểm đầu)
- Stereo, 44,1 kHz, MP3 128–192 kbps
- Âm lượng chuẩn khoảng -14 LUFS, dung lượng nên < 4 MB
- Định dạng nhận: `.mp3`, `.ogg`, `.wav`, `.m4a`

## Danh sách file cần (7/10 đã có)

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
