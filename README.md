# Chiến Dịch 141

Web game lane-runner 3 làn bằng **Vite + TypeScript + Three.js**: CSHS lái xe máy truy đuổi tên cướp ôm bao tiền rách qua phố đêm Việt Nam.

## Lệnh cơ bản

```bash
npm install
npm run dev              # Chạy server phát triển (dùng -- --host để mở trên điện thoại)
npm run build            # Kiểm tra TypeScript strict và build production
npm run lint             # Chạy ESLint
npm run validate:segments # Kiểm tra toàn bộ file segment JSON trong src/data/segments/
```

## Cách playtest (Prototype Casual 190s)

1. Mở `http://localhost:5173` để chơi trọn vòng như người dùng thật:
   - **Menu → CS0 (Lột áo) → Phase 1 (120s) → CS2 (Đồ nghề) → Phase 2 (60s) → CS3 (Hết đạn) → Phase 3 (10s) → CS4 (Bắt gọn) / CS5 (Thua) → Bảng kết quả**.
   - Từ lượt chơi thứ 2 trở đi, chạm màn hình hoặc bấm `Space`/`Enter` để bỏ qua cutscene ngay.
   - Tiền nhặt được (và thưởng `+1.000.000đ` khi bắt gọn) tự lưu vào ví `localStorage` (`cd141.wallet`), tải lại trang vẫn giữ nguyên.
2. Mở **`http://localhost:5173/?debug=1`** để bật chế độ Debug Playtest:
   - Hiện khung hitbox AABB (cyan = người chơi, đỏ = vật cản nhỏ hơn mesh 10%) và bảng thông số `FPS`, `PhaseTime`, `Total / 190s`, `Speed`, `Gap`, `Mem`.
   - Phím **`1` / `2` / `3`**: nhảy thẳng vào Phase 1, Phase 2 hoặc Phase 3.
   - Phím **`G`**: bật/tắt bất tử (God mode).
   - Phím **`T`**: tua nhanh `+15s` trong phase hiện tại (tiện kiểm tra giây 45, 60, 90, 120).
   - Phím **`C` / `X` / `V`**: kích hoạt nhanh buff CSGT / Khiên CSCĐ / Máy hút bụi.
3. Kiểm tra lại sự kiện thoại EV-CSGT lần đầu: mở DevTools Console chạy `localStorage.removeItem('cd141.csgtIntroSeen')`.

## Danh sách con số nên chỉnh khi playtest (`src/config.ts`)

| Nhóm trong `src/config.ts` | Tham số | Giá trị hiện tại | Ý nghĩa khi cân bằng |
| --- | --- | --- | --- |
| `PHASE_1` | `START_SPEED` / `END_SPEED` | `14` → `26 m/s` | Cảm giác tốc độ truy đuổi 0–120s |
| `PHASE_1` | `GAP_NATURAL_CLOSE_RATE` | `0.55 m/s` | Tốc độ thu hẹp khoảng cách ngoài giờ nghỉ mệt |
| `PHASE_1` | `REST_TIMES` / `REST_MAX_DURATION` | `[45, 90]s` / `6s` | Nhịp thở dốc của cướp để tạo cao trào |
| `PHASE_2` | `SPEED` | `28 m/s` | Tốc độ bám sát 60s |
| `PHASE_2` | `THROW_INTERVAL_EARLY` / `LATE` | `4.0s` → `2.5s` | Mật độ ném bom/súng/đinh/két bia |
| `PHASE_2` | `BOMB_WARN_SEC` / `GUN_WARN_SEC` | `1.2s` / `1.0s` | Thời gian phản xạ trước khi nổ/bắn |
| `PHASE_2` | `VEHICLE_KEEP_RATIO` | `0.5` | Tỉ lệ xe cộ giữ lại khi đang né đồ ném |
| `PHASE_3` | `TARGET_TAPS` / `DECAY_PER_SEC` / `IDLE_GRACE_SEC` | `30` / `2/s` / `0.38s` | Độ khó bấm liên tục 10s (3 lần/s thắng, 2 lần/s thua) |
| `BUFF` | `PITY.*` | `10s / 16s / 22s` | Mốc xuất hiện 3 buff (đảm bảo mỗi lượt gặp đủ) |
| `PLAYER` | `LANE_CHANGE_DURATION` / `JUMP_DURATION` / `SLIDE_DURATION` | `0.15s` / `0.7s` / `0.7s` | Độ mượt và nhạy của thao tác điều khiển |
| `COLLISION` | `OBSTACLE_HITBOX_SHRINK` | `0.1` (10%) | Độ rộng rãi của hitbox công bằng |
