# PHASE 1 — Khung dự án + đường 3 làn

**Mục tiêu:** dựng khung Vite + TS + Three.js đúng cấu trúc thư mục trong CLAUDE.md, có một con đường 3 làn chạy vô tận và vòng lặp game chuẩn.

## Cần làm
1. `npm create vite@latest` (vanilla-ts), thêm `three` + `@types/three`, ESLint + Prettier cơ bản.
2. `src/core/GameLoop.ts`: fixed-step 60Hz cho update, render theo requestAnimationFrame, có pause/resume, giới hạn delta khi tab bị ẩn.
3. `src/core/EventBus.ts` (typed events), `src/core/StateMachine.ts` (state: Boot, Menu, Playing, Paused, Cutscene, GameOver, Win), `src/core/Rng.ts` (có seed).
4. `src/config.ts`: hằng số đường (LANE_WIDTH = 2.2, LANE_COUNT = 3), tốc độ, camera…
5. `src/world/Road.ts`: đường tái sử dụng tile (vòng tile khi đi qua camera), vạch kẻ làn, vỉa hè hai bên. Màu phẳng, chưa cần texture.
6. Camera sau lưng, hơi cao, nhìn xuống ~15°; ánh sáng đêm (nền xanh than, fog, 1 đèn pha trước xe).
7. Người chơi tạm là một khối hộp, chạy thẳng làn giữa với tốc độ 14 m/s.
8. Resize theo cửa sổ, pixelRatio tối đa 2; overlay debug (FPS, tốc độ, quãng đường) khi `?debug=1`.
9. Tạo `docs/PROGRESS.md`.

## Không làm
Điều khiển, vật cản, UI menu.

## Tiêu chí nghiệm thu
- [ ] `npm run dev` chạy được, thấy đường 3 làn trôi liên tục, không hở đường nối tile.
- [ ] Chạy 5 phút không tăng bộ nhớ (`renderer.info.memory` ổn định).
- [ ] Chuyển tab rồi quay lại không bị nhảy vị trí.
- [ ] `npm run build` không lỗi TypeScript.
