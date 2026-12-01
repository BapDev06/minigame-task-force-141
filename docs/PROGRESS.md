# Tiến độ dự án — Chiến Dịch 141

## Phase 1 — Khung dự án + đường 3 làn

### Việc đã làm
- Chuyển cấu hình dự án sang **Vite + TypeScript strict + Three.js** (gỡ bỏ template React, cấu hình ESLint + Prettier).
- Dựng các module lõi trong `src/core/`:
  - `GameLoop.ts`: fixed-step 60Hz cho `update`, `requestAnimationFrame` cho `render` (có nội suy `alpha`), hỗ trợ `pause`/`resume`, kẹp `MAX_FRAME_DELTA = 0.1s` và xử lý `visibilitychange` để chuyển tab không bị nhảy vị trí.
  - `EventBus.ts`: hệ thống sự kiện typed (`on`, `off`, `once`, `emit`, `clear`).
  - `StateMachine.ts`: máy trạng thái (`Boot`, `Menu`, `Playing`, `Paused`, `Cutscene`, `GameOver`, `Win`).
  - `Rng.ts`: PRNG có seed (Mulberry32).
  - `Game.ts`: khởi tạo renderer (`pixelRatio` tối đa 2), scene đêm + fog xanh than, camera sau lưng nhìn xuống ~15°, đèn pha trước xe (`SpotLight`), khối hộp người chơi chạy làn giữa 14 m/s, resize theo cửa sổ, overlay debug khi `?debug=1`, và `dispose()` giải phóng tài nguyên.
- Tạo `src/config.ts` tập trung toàn bộ hằng số đường, tốc độ, camera, ánh sáng, vòng lặp.
- Tạo `src/world/Road.ts`: đường 3 làn (`LANE_WIDTH = 2.2`, `LANE_COUNT = 3`) tái sử dụng 10 tile (mỗi tile 20m, dùng chung geometry/material) với vạch kẻ làn, vạch viền vàng, bó vỉa xen kẽ và vỉa hè hai bên.

### Giả định đã chọn
- Dùng `npm` thay cho `pnpm` vì môi trường hiện tại chưa cài sẵn `pnpm` (phù hợp với lệnh `npm run dev` / `npm run build` trong `CLAUDE.md`).
- Giữ nguyên thư mục `.docs/` làm tài liệu tham khảo và tạo `docs/PROGRESS.md` tại gốc dự án đúng theo yêu cầu Phase 1.
- Khối hộp người chơi tạm có thêm 1 dải vàng phản quang ở lưng và chóa đèn phía trước để dễ quan sát hướng di chuyển trong đêm.
- Overlay `?debug=1` hiển thị thêm `State` và `Mem (geometries / textures)` ngoài FPS, tốc độ, quãng đường để dễ nghiệm thu tiêu chí ổn định bộ nhớ.

### Việc còn lại
- Sang **Phase 2**: hệ thống làn (`LaneSystem`), điều khiển vuốt/phím + input buffer 0,15s, nhảy/chui và hủy nhảy khi vuốt xuống.
