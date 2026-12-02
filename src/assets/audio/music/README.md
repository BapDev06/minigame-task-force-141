# Nhạc nền (`src/assets/audio/music/`)

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

- Đặt file `bg.mp3` (hoặc .ogg/.wav/.m4a) ở đây để thay nhạc nền mặc định `public/music/bg.mp3`.
- Nhạc chỉ bắt đầu khi vào chạy (sau cảnh mở đầu), tự vặn nhỏ khi có cutscene / lồng tiếng.

## Định dạng khuyên dùng

- Lặp liền mạch (điểm cuối nối khớp điểm đầu)
- Stereo, 44,1 kHz, MP3 128–192 kbps
- Âm lượng chuẩn khoảng -14 LUFS, dung lượng nên < 4 MB
- Định dạng nhận: `.mp3`, `.ogg`, `.wav`, `.m4a`

## Danh sách file cần (0/1 đã có)

| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |
| --- | --- | --- | --- |
| `bg.mp3` | — | Nhạc nền khi chạy (mặc định public/music/bg.mp3) | Nhạc lặp (loop) liền mạch 60–180s, nhịp nhanh 120–150 BPM, không lời; âm lượng chuẩn ~ -14 LUFS |
