# Âm thanh thay thế (`src/assets/audio/`)

<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->

Thả file vào thư mục con, build lại là game tự dùng. Xem README trong từng thư mục để biết cần file nào, nội dung gì:

| Thư mục | Dùng cho |
| --- | --- |
| [`sfx/`](sfx/README.md) | Hiệu ứng âm thanh (nhặt tiền, va chạm, còi, nổ...) |
| [`voice/`](voice/README.md) | Lồng tiếng cutscene & bong bóng thoại |
| [`music/`](music/README.md) | Nhạc nền (`bg.mp3`) |

Hiện còn **38** khoá dùng âm thanh tổng hợp / mặc định. Thêm khoá mới: sửa `src/data/audio-manifest.json` rồi gọi khoá đó trong `AudioSystem`.
