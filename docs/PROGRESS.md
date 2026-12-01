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

---

## Phase 2 — Điều khiển xe (vuốt + bàn phím)

### Việc đã làm
- Cập nhật `src/config.ts`: bổ sung hằng số `INPUT` (ngưỡng vuốt 30px, vận tốc flick, `BUFFER_TTL = 0.15s`), `PLAYER` (thời gian đổi làn 0,15s, nhảy parabol 0,7s cao 1,6m, rơi nhanh 26 m/s khi hủy nhảy, chui 0,7s giảm 50% hitbox, lắc biên 0,16s) và `CAMERA` (bám làn mềm lerp + nghiêng roll nhẹ khi đổi làn).
- Tạo `src/world/LaneSystem.ts`: quy đổi chỉ số 3 làn (`0` trái, `1` giữa, `2` phải) sang tọa độ X và kiểm tra biên hợp lệ.
- Tạo `src/input/InputManager.ts`:
  - Chuẩn hóa đầu vào thành `LEFT | RIGHT | JUMP | SLIDE | TAP`.
  - Mobile touch: nhận vuốt khi dịch chuyển ≥ 30px ngay trong `touchmove` hoặc flick nhanh ở `touchend`, lấy hướng theo trục lớn hơn; gọi `preventDefault()` với `{ passive: false }` để chặn cuộn trang/zoom.
  - Bàn phím: mũi tên, WASD, Space (chặn cuộn trang, bỏ qua `repeat`); hỗ trợ kéo/click chuột trên desktop.
  - Bộ đệm input 0,15s (`enqueue`, `consume`, `update`): lệnh đến lúc chưa thực hiện được sẽ giữ trong hàng đợi tối đa 0,15s và kích hoạt ngay khi được phép.
- Tạo `src/entities/Player.ts`:
  - 4 trạng thái (`Run`, `LaneChange`, `Jump`, `Slide`), trong đó đổi làn ngang hoạt động độc lập khi đang nhảy/chui.
  - Đang nhảy mà `SLIDE` → hủy nhảy, rơi nhanh xuống đất rồi vào ngay `Slide`.
  - Đang ở làn ngoài cùng mà vuốt ra ngoài → xe lắc nhẹ rồi bật về, không thua.
  - Hitbox AABB (`THREE.Box3`) tự động cập nhật theo vị trí và chiều cao tư thế (giảm 50% khi chui); hiển thị khung `Box3Helper` khi `?debug=1`.
- Cập nhật `src/core/Game.ts`: tích hợp `InputManager` + `Player`, đèn pha bám theo xe, camera bám làn mềm (`lerp`) và hơi nghiêng (`rotateZ`) khi đổi làn, mở rộng debug overlay hiện thêm `Lane`, `State`, `Pos`, `BoxH`, `Input`.

### Giả định & lưu ý đã ghi nhận
- Cho phép bấm `JUMP` để thoát ngay khi đang `Slide` (cảm giác runner nhạy hơn).
- **Lưu ý tài nguyên 3D**: file model cáo nằm tại `public/models/fox_rigged_v2.glb` (sẽ load qua đường dẫn `/models/fox_rigged_v2.glb` ở **Phase 8a**).

### Việc còn lại
- Sang **Phase 3**: hệ thống segment JSON (`SegmentManager`), 3 loại vật cản cơ bản (đổi làn / nhảy / chui), va chạm AABB (hitbox vật cản nhỏ hơn hình ~10%), vấp là thua và màn Game Over tối giản.
