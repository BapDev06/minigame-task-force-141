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

---

## Phase 3 — Hệ thống segment + vật cản + va chạm

### Việc đã làm
- Cập nhật `src/config.ts`: định nghĩa đầy đủ 10 loại vật cản (`OBSTACLES`: đổi làn `motorbike`/`taxi`/`bus`/`cargoTricycle`; nhảy `pothole`/`lowBarrier`/`streetVendor`; chui `hangingSign`/`boomGate`/`clothesline`), hằng số `SEGMENT` (dài 120m, trống 10m đầu/cuối, 3 segment phía trước, khoảng cách hàng tối thiểu 0,6s ở 28 m/s) và `COLLISION` (thu nhỏ hitbox vật cản 10%, cửa sổ Near-miss 0,2s, camera shake).
- Tạo `src/world/SegmentSchema.ts`: định nghĩa schema TypeScript cho segment JSON (`obstacles`, `money`, `buffSlots`) và hàm `validateSegmentData()` kiểm tra đủ luật khi load.
- Tạo 4 segment mẫu trong `src/data/segments/`: `city-easy.json`, `city-medium.json`, `residential-easy.json`, `residential-medium.json` (tự động nạp bằng `import.meta.glob`, thêm segment mới chỉ cần thêm file JSON).
- Tạo `src/entities/Obstacle.ts`: thực thể vật cản tái sử dụng theo cơ chế object pooling, dùng chung 1 `unitBox` geometry + material cache theo loại (không rò bộ nhớ), hình dáng phân biệt rõ 3 cách né (xe có đèn hậu đỏ; vật nhảy thấp có viền sáng trên; vật chui treo cao `yBottom = 1.05m` kèm 2 cột chống trang trí), hitbox thu nhỏ 10% so với mesh, có `Box3Helper` đỏ khi `?debug=1`.
- Tạo `src/world/SegmentManager.ts`: luôn giữ 3 segment phía trước, nhận `pickNext(context)` từ bên ngoài (mặc định đổi biome mỗi 4 segment + tránh lặp 3 segment gần nhất), trả vật cản đã qua về pool, có `reset()` dọn sạch khi chơi lại.
- Tạo `src/systems/CollisionSystem.ts` & cập nhật `src/core/EventBus.ts`: kiểm tra AABB player vs obstacle (emit `player:crash`) và Near-miss làn kề trong 0,2s (emit `score:nearMiss`).
- Cập nhật `src/core/Game.ts` & `src/style.css`: xử lý va chạm (dừng xe, rung camera, hiện màn hình **THUA** tối giản + nút **Chơi lại** / phím `Enter`/`Space`/`R`), toast `NEAR MISS! +25`, và phím `G` bật/tắt bất tử khi `?debug=1`.
- Tạo script `scripts/validate-segments.mjs` và lệnh `npm run validate:segments` trong `package.json`.

### Giả định đã chọn
- Dùng tốc độ tối đa tham chiếu `28 m/s` (Casual Phase 2) để tính khoảng cách tối thiểu giữa 2 hàng vật cản (`0.6s × 28 = 16.8m`) nhằm đảm bảo mọi segment đều an toàn cho cả Phase 1 và Phase 2.
- Segment đầu tiên bắt đầu tại `z = -24m` để người chơi có khoảng ~1,5 giây quan sát đường khi mới vào hoặc vừa bấm Chơi lại.
- Hai cột chống bên lề của vật cản chui (`hangingSign`, `boomGate`, `clothesline`) chỉ mang tính thị giác, không nằm trong hitbox AABB.

### Việc còn lại
- Sang **Phase 4**: thực thể Tên cướp (`Thief`), thanh khoảng cách, vệt tiền rơi (`Pickup`), nhặt tiền và cộng điểm.

---

## Phase 4 — Cướp + khoảng cách + tiền rơi + Phase 1 (0–120s)

### Việc đã làm
- Cập nhật `src/config.ts` & `src/core/EventBus.ts`: bổ sung hằng số `PHASE_1` (120s, tốc độ 14→26 m/s tăng bậc mỗi 15s, `gap` 150m → tối thiểu 30m, mốc nghỉ mệt 45s & 90s tối đa 6s, chuyển khu vực ở 60s), `THIEF`, `MONEY` (10.000đ / 100.000đ / 500.000đ) và `SCORE`; thêm event `money:collect`, `thief:restStart`, `thief:restEnd`, `phase:end`.
- Tạo `src/entities/Thief.ts`: khối đen + bao tiền sau yên + đèn hậu đỏ phát sáng + `PointLight` đỏ; vị trí Z suy ra từ biến logic `gap`; chủ động né vật cản và đổi làn ngẫu nhiên; có trạng thái nghỉ mệt (tấp lề, thở dốc).
- Tạo `src/entities/Pickup.ts`: tiền rơi `trail` (10k), `bundle` (100k), `stack` (500k) dùng object pooling (chung 3 geometry & 3 material), xoay tròn + lắc lư, hitbox rộng hơn vật cản để dễ nhặt.
- Cập nhật `src/world/SegmentManager.ts` & thêm `src/data/segments/residential-hard.json`:
  - Spawn tiền từ `money[]` với tự động chỉnh độ cao `y` theo ngữ cảnh (nhảy / chui / mặt đất) và bỏ qua nếu trùng vật cản đổi làn.
  - Hỗ trợ chèn **1 segment cổng chào chuyển khu vực** (`transition-gate`, dài 40m) giữa Thành thị và Khu dân cư.
  - Hỗ trợ `spawnMoneyBurst()` rải đợt tiền dày khi cướp nghỉ mệt rồi rồ ga chạy tiếp.
- Tạo `src/systems/PhaseSystem.ts`: điều phối toàn bộ Phase 1 (0–120s), tốc độ theo bậc mỗi 15s, biến `gap` kẹp cứng `>= 30m`, đồng hồ đếm ngược có `pauseClock()`/`resumeClock()`, sự kiện nghỉ mệt giây 45 & 90, chọn segment `city` (0–60s, độ khó 1→2) → cổng chào → `residential` (60–120s, độ khó 2→3) bằng ước tính `earliestArrivalSec` theo tốc độ tối đa để dây phơi đồ chỉ xuất hiện sau giây 60.
- Tạo `src/systems/ScoreSystem.ts` & `src/ui/Hud.ts`: tính điểm (1 điểm/m + 25 near-miss + thưởng khoảng cách cuối Phase 1), HUD tạm sát mép trên (thanh khoảng cách ta ←→ cướp, đồng hồ + phase, tiền nhặt nhảy số, điểm), bong bóng thoại cướp nghỉ mệt và bảng **"HẾT PHASE 1"**.
- Cập nhật `src/systems/CollisionSystem.ts`, `src/core/Game.ts`, `src/style.css` và `scripts/validate-segments.mjs` (kiểm tra thêm tiền không trùng vật cản đổi làn).

### Giả định đã chọn
- Ánh xạ `gap` logic (30–150m) sang khoảng cách hiển thị 3D (13–62m) để tên cướp và đèn hậu đỏ luôn nhìn rõ phía trước trong phạm vi sương mù đêm (`FOG_FAR = 135m`).
- Thêm phím `T` khi bật `?debug=1` để tua nhanh `+15s` giúp playtest nhanh các mốc 45s, 60s, 90s và 120s.

### Việc còn lại
- Sang **Phase 5**: hệ thống 3 buff (`BuffSystem`: CSGT Dọn đường + sự kiện thoại EV-CSGT lần đầu lưu localStorage, Khiên CSCĐ Hộ tống, Máy hút bụi).

---

## Ghi chú tài nguyên 3D (`public/models/`) — sẵn sàng cho Phase 8a & Phase 8

Đã giải nén toàn bộ 16 model 3D từ `Model3d.zip` vào `public/models/` (cùng với `fox_rigged_v2.glb` có sẵn):
- **Nhân vật cáo (8 file)**:
  - `fox_congan.glb` (CSHS / cảnh sát)
  - `fox_cuop.glb` (Tên cướp)
  - `fox_csgt.glb` (CSGT)
  - `fox_cscd.glb` (CSCĐ)
  - `fox_banhangrong.glb` (Người bán hàng rong)
  - `fox_dan1.glb`, `fox_dan2.glb` (Dân thường / CSHS thường phục)
  - `fox_mpc.glb` (Chủ tiệm / NPC)
- **Xe máy (5 file)**: `bike_cshs.glb`, `bike_congan.glb`, `bike_csgt.glb`, `bike_cscd.glb`, `bike_xeso.glb`
- **Vật phẩm & Props (3 file)**: `cash_stacks.glb`, `item_vacuum.glb`, `mpc_booth.glb`
- **Model gốc sẵn có**: `fox_rigged_v2.glb`

---

## Phase 5 — Buff CSGT, khiên CSCĐ, máy hút bụi + thoại CSGT lần đầu

### Việc đã làm
- Cập nhật `src/config.ts` & `src/core/EventBus.ts`: bổ sung hằng số `BUFF` (CSGT 5s + 1s chuyển tiếp, tốc x1.5, rút ~40m gap, tầm đẩy 38m; CSCĐ đỡ 1 lần + 1,5s bất tử nhấp nháy, trùng khiên +100.000đ; Máy hút bụi 30s bán kính 15m; chu kỳ pity; key `cd141.csgtIntroSeen`) và các event `buff:collect`, `buff:shieldBreak`, `buff:duplicateShield`.
- Tạo `src/entities/BuffPickup.ts`: biểu tượng 3 buff trên đường (`csgt` vàng, `cscd` xanh rằn ri, `vacuum` cyan) dùng object pooling chung geometry/material.
- Tạo `src/systems/BuffSystem.ts`:
  - `getBuffDuration(buff, mode, upgradeLevel)` (Casual luôn dùng cấp 0, sẵn sàng nối nâng cấp Endless ở Phase 7).
  - Bộ đếm pity `pickBuffForSlot(slotEtaSec)` đặt buff vào `buffSlots` ổn định (CSGT 1–2 lần/phase, CSCĐ ~1 lần/30–40s, Máy hút bụi ~1 lần/60s) đảm bảo mỗi lượt Phase 1 đều gặp đủ 3 buff.
  - Quy tắc chồng buff đúng GDD: trùng khiên → +100.000đ; đang Dọn đường không tiêu hao khiên; nhặt lại CSGT/Máy hút bụi → reset đủ thời lượng.
  - Hình khối 3D đi kèm (tái sử dụng): 2 hàng khối vàng CSGT dọc lề đường, 1 khối xanh CSCĐ chạy kèm sau lưng xe, 1 máy hút bụi cyan gắn sau yên.
- Tạo `src/ui/Dialogue.ts`: sự kiện thoại **EV-CSGT** 3 câu trong 10s, lưu cờ `cd141.csgtIntroSeen` trong `localStorage`, tạm dừng game & đồng hồ phase suốt 10s thoại; các lần nhặt sau chỉ hiện toast `"Dọn đường cho anh!"` 1s không dừng game.
- Cập nhật `src/entities/Obstacle.ts` (đẩy trượt dạt lề khi CSGT Dọn đường + `shatter()` khi khiên vỡ), `src/entities/Pickup.ts` (`pullTowards` hút tiền 3 làn bán kính 15m), `src/entities/Player.ts` (`setBlinking` nhấp nháy 1,5s), `src/world/SegmentManager.ts`, `src/systems/CollisionSystem.ts`, `src/systems/PhaseSystem.ts`, `src/ui/Hud.ts` (thẻ buff đếm lùi góc dưới trái + toast), `src/core/Game.ts` và `src/style.css`.

### Giả định đã chọn
- Trong `?debug=1`, bổ sung phím tắt test nhanh: `C` (nhặt CSGT), `X` (nhặt Khiên CSCĐ), `V` (nhặt Máy hút bụi) ngoài `G` (God) và `T` (+15s).
- Mốc thời gian 3 câu thoại EV-CSGT chia là 3.2s + 3.6s + 3.2s = đúng 10.0s.

### Việc còn lại
- Sang **Phase 6**: Phase 2 (Áp sát 120–180s, cướp ném bom/súng/túi đinh/két bia) + Phase 3 (Hạ gục 180–190s bấm liên tục trên đường đê) + xếp hạng sao & đủ vòng lặp Casual 190s.

---

## Phase 6 — Áp sát + Hạ gục + thắng/thua + cutscene placeholder → trọn vòng Casual 190s

### Việc đã làm
- Tạo `src/save/Storage.ts`: lưu ví tiền (`cd141.wallet`) kể cả khi thua, đếm lượt chơi (`cd141.playCount`) để bỏ qua cutscene bằng 1 chạm từ lần chơi thứ 2.
- Tạo `src/entities/Projectile.ts` (`ProjectileManager`): 4 loại đồ cướp ném trong Phase 2 (`bomb` cảnh báo vòng đỏ 1,2s; `gun` tia laser đỏ 1,0s; `nails` đinh 1–2 làn nhảy qua; `crate` két bia lăn), nhịp 4s → 2,5s, 10s cuối có đợt 2 món liên tiếp luôn chừa ít nhất 1 làn an toàn; né thành công +50 điểm; CSGT quét sạch đồ ném; Khiên CSCĐ chặn được cả bom/đạn.
- Tạo `src/systems/CutsceneSystem.ts`: hàng đợi cutscene dạng dữ liệu (camera path + letterbox text + thời lượng) cho đủ 6 cutscene placeholder (`CS0`, `CS2`, `CS3`, `CS4`, `CS5a`, `CS5b`), dừng đồng hồ 190s và bỏ qua bằng 1 chạm từ lần chơi thứ 2.
- Nâng cấp `src/systems/PhaseSystem.ts`: trọn bộ 3 phase (P1 120s → P2 60s tốc 28 m/s gap 12–20m giảm 50% xe cộ xen kẽ biome mỗi 2 segment → P3 10s đường đê trống không vật cản, tắt vuốt, bật TAP 30 nấc với `IDLE_GRACE_SEC = 0.38s` và `DECAY_PER_SEC = 2` giúp 3 lần/s thắng, 2 lần/s thua).
- Nâng cấp `src/systems/ScoreSystem.ts`: đầy đủ công thức điểm GDD (bonus cuối P1 `(150 - gap) × 10`, né đồ ném +50, bonus bắt gọn `1.000 + 100 × s còn thừa` + `1.000.000đ` vào ví, không dùng khiên `×1,2`, xếp hạng 1/2/3 sao).
- Tạo `src/ui/Screens.ts` (Menu tạm + Bảng kết quả thắng/thua/sao/ví) và nâng cấp `src/ui/Hud.ts` (thanh húc Phase 3 giữa màn hình rung theo mỗi lần bấm).
- Nối trọn vòng Casual 190s trong `src/core/Game.ts`, thêm phím debug `1/2/3` nhảy thẳng phase khi `?debug=1`, và cập nhật mục **"Cách playtest"** + bảng tham số cân bằng trong `README.md`.

### Giả định đã chọn
- Quy ước "ngừng bấm" ở Phase 3 là khoảng nghỉ `> 0.38s` giữa 2 lần chạm rồi mới tụt 2 nấc/giây, đảm bảo đúng tiêu chí cân bằng: bấm đều 3 lần/giây trong 10s đạt 30 nấc (thắng), bấm 2 lần/giây không đủ 30 nấc (thua), ngừng bấm thanh tụt rõ rệt 2 nấc/giây.

### Việc còn lại
- Sang **Phase 7**: Chế độ Endless vô tận + màn hình Nâng cấp 3 buff (10 cấp, công thức giá `500.000đ × 1,5^(n-1)`, chỉ áp dụng trong Endless) + kỷ lục cá nhân.

### Tối ưu hiệu năng trước Phase 7 (khắc phục tụt FPS 30–50)
- `src/world/Road.ts`: chuyển toàn bộ 10 tile đường sang `THREE.InstancedMesh` — giảm từ **330 draw calls** xuống chỉ còn **6 draw calls** duy nhất.
- `src/world/Road.ts`, `src/entities/Obstacle.ts`, `src/entities/Pickup.ts`: chuyển `MeshStandardMaterial` (PBR nặng) sang `MeshLambertMaterial` (nhẹ hơn 2–3× trên GPU mobile, vẫn nhận đủ đèn pha).
- `src/world/SegmentManager.ts`: tái sử dụng 3 mảng đệm nội bộ thay vì cấp phát mảng mới mỗi frame.
- `src/ui/Hud.ts` & `src/style.css`: cache chuỗi cũ để chỉ cập nhật DOM khi giá trị thực sự thay đổi; đổi thanh tiến trình từ `width` sang `transform: scaleX()` tránh layout reflow 60Hz.
- `src/core/Game.ts`: cap `pixelRatio = 1.5` trên thiết bị cảm ứng (mobile) để giảm ~44% tải GPU mà vẫn sắc nét; thêm `Calls` và `Tris` vào `?debug=1`.

---

## CI/CD GitHub Pages (nhánh `gh-page`)
- Cập nhật `vite.config.ts`: `base` dùng `'/'` khi `dev` và `'/minigame-task-force-141/'` khi `build` (khớp repo `BapDev06/minigame-task-force-141`).
- Tạo `.github/workflows/deploy.yml`: tự động chạy trên `push` vào `main` và `workflow_dispatch` (Node 20, cache npm, `npm ci`, `validate:segments`, `lint`, `build`, deploy `./dist` lên nhánh `gh-page` qua `peaceiris/actions-gh-pages@v4`).
- Lưu ý cho Phase 8a: khi load model 3D từ `public/models/*.glb`, luôn ghép với `import.meta.env.BASE_URL` (VD: `` `${import.meta.env.BASE_URL}models/fox_congan.glb` ``) để không bị 404 trên subpath GitHub Pages.

---

## Phase 7 — Chế độ Endless + cửa hàng nâng cấp

### Việc đã làm
- Tách hai chế độ chơi riêng biệt dùng chung `PhaseSystem`:
  - `src/modes/CasualMode.ts`: trọn bộ Casual 190s, luôn dùng buff cấp 0.
  - `src/modes/EndlessMode.ts`: vòng lặp vô tận Truy đuổi 60s → Áp sát 30s (không có Phase 3), tốc độ `16 m/s + 2 m/s mỗi vòng` trần `40 m/s` (từ vòng 13), nhịp ném đồ nhanh hơn 10%/vòng tối thiểu `1,5s`, đổi biome mỗi 4 segment, không lặp 3 segment gần nhất, tỉ lệ độ khó 3 tăng dần theo vòng, khiên CSCĐ có hạn `20s + cấp`, lưu kỷ lục quãng đường `bestDistance`.
- Nâng cấp `src/save/Storage.ts`: gộp toàn bộ save vào 1 object JSON có `version` (`cd141.save`: `version`, `wallet`, `upgrades`, `bestScoreCasual`, `bestDistance`, `playCount`, `csgtIntroSeen`, `settings`), tự động migrate từ các key `cd141.*` cũ, bọc `try/catch` toàn diện để xóa `localStorage` giữa chừng không bao giờ crash.
- Tạo `src/systems/UpgradeSystem.ts`: mỗi buff 0–10 cấp, giá lên cấp `n` = `500.000đ × 1,5^(n-1)` làm tròn đến `1.000đ` (cấp 1 = `500.000đ`, cấp 5 = `2.531.000đ`, cấp 10 = `19.222.000đ`); thời lượng = gốc + cấp, chỉ áp dụng trong Endless (`getBuffDuration()` luôn giữ cấp 0 trong Casual).
- Nâng cấp `src/ui/Screens.ts`, `src/ui/Hud.ts`, `src/systems/BuffSystem.ts`, `src/entities/Projectile.ts`, `src/core/Game.ts`, `src/style.css`:
  - Menu chính có đủ **Casual**, **Endless**, **Nâng cấp**, ví tiền và kỷ lục 2 chế độ.
  - Màn hình **Nâng cấp** có 3 thẻ buff, 10 vạch cấp, thời lượng hiện tại → sau khi nâng, giá, nút Mua (disable khi thiếu tiền/max), ghi rõ *"Chỉ áp dụng trong Endless"*.
  - HUD Endless hiển thị `X m · Vòng Y` thay đồng hồ đếm ngược, thẻ Khiên CSCĐ hiển thị đếm lùi thời hạn trong Endless.

### Giả định đã chọn
- Trong `?debug=1`, thêm phím `M` (+5.000.000đ vào ví để test cửa hàng nâng cấp) và `N` (nhảy thẳng lên Vòng 13 ở 40 m/s trong Endless).

### Việc còn lại
- Sang **Phase 8a**: nạp model cáo 3D (`public/models/*.glb`, dùng `import.meta.env.BASE_URL`) cho các vai nhân vật và hệ thống animation theo trạng thái.

---

## Kế hoạch đợt tiếp theo (nhánh `feat/phase-7-9-polish`, 2026-12-02)

Làm nối tiếp Phase 7 → 8a → 8 → 9 trong kiến trúc hiện tại của repo, tham khảo và port các module tự chứa từ prototype (`G:\code\task-force-141`), sau đó áp dụng gói phản hồi gameplay.

### Phase 7 — Endless + nâng cấp
- `src/save/Storage.ts`: 1 object save có version (`cd141.save`), migrate từ các key `cd141.*` cũ, bọc try/catch.
- `src/systems/UpgradeSystem.ts`: 0–10 cấp/buff, giá 500.000 × 1,5^(n−1) làm tròn 1.000đ; `getBuffDuration()` chỉ cộng cấp trong Endless.
- `src/modes/CasualMode.ts`, `src/modes/EndlessMode.ts`: công thức tốc độ / nhịp ném / chọn segment theo vòng (Truy đuổi 60s + Áp sát 30s, 16 m/s +2/vòng, trần 40, nhịp ném −10%/vòng, tối thiểu 1,5s).
- Menu: Casual / Endless / Nâng cấp + ví. Màn Nâng cấp 3 thẻ. HUD Endless: quãng đường + vòng. Lưu kỷ lục.

### Phase 8a — Nhân vật cáo
- Port `src/characters/*` + `src/data/roles.json` từ prototype (dùng bộ GLB riêng từng vai đã có trong `public/models/`). Player/Thief/CSGT/CSCĐ dùng model, hitbox giữ nguyên. Trang `?anim=1`.

### Phase 8 — Art pass
- Màn loading có %, font tự host (`@fontsource/anton-sc`, `@fontsource-variable/playpen-sans`).
- Đường: nhà phố hai bên (InstancedMesh), cột đèn + quầng sáng, graffiti chữ ngẫu nhiên trên tường, ngã tư. Ánh sáng sáng hơn.
- Vật cản dựng hình chi tiết (port `ObstacleMeshes` từ prototype), âm thanh Web Audio + nhạc nền `public/music/bg.mp3`.

### Phase 9 — Cutscene + polish
- Cutscene in-engine với model: CS0 (bà đi bộ bị giật túi → cướp phóng đi → công an từ lề leo lên xe đuổi theo), CS2, CS3, CS4, CS5a (ngã xe văng người), CS5b. Bỏ qua được từ lần 2.
- Cài đặt (âm thanh, rung, chất lượng), hướng dẫn lần đầu, thẻ chia sẻ kết quả, xử lý mất WebGL context, meta Open Graph.

### Gói phản hồi gameplay
1. Nhạc nền chỉ phát khi bắt đầu chạy.
2. Lần đầu nhặt CSGT: thay hộp thoại 10s bằng cutscene camera (2 CSGT phóng lên hộ tống), dừng sinh vật cản, không hiện đếm giờ.
3. Phase Áp sát: cướp chạy xa hơn (hình ảnh ~22–30 m) để kịp né đồ ném.
4. Súng laser → súng phóng lựu: đạn bay chậm từ đúng vị trí xe cướp dọc làn, né được.
5. Thêm vật cản đa dạng (xe tải có dốc, chuỗi xe tải lướt nóc thùng, ngã tư, thùng phuy, cột điện đổ) và thêm segment.
6. Khiên CSCĐ có thời hạn ở cả Casual; xe CSCĐ chạy phía trước cầm khiên chắn (bỏ khối đi kèm).
7. Bỏ toast giữa màn khi nhặt buff / né đòn / khiên vỡ.
8. Game sáng hơn.
9. Graffiti chữ ngẫu nhiên trên tường nhà.

---

## Hoàn thành Phase 7 → 8a → 8 → 9 + Gói phản hồi gameplay (2026-12-02)

### Đã hoàn thiện
- **Phase 7 (Endless + Nâng cấp)**: `Storage.ts` (save gộp có version + migrate), `UpgradeSystem.ts` (0–10 cấp, chỉ cộng thời lượng ở Endless), `CasualMode.ts` & `EndlessMode.ts`, `PhaseSystem.ts` hỗ trợ cả 2 chế độ, màn hình Menu/Nâng cấp/Kết quả + lưu kỷ lục.
- **Phase 8a (Nhân vật cáo 3D)**: `src/characters/*` + `src/data/roles.json`, load toàn bộ model GLB trong `public/models/`, hỗ trợ `?anim=1` (AnimViewer).
- **Phase 8 (Art pass + Âm thanh)**: màn loading có `%`, font tự host (`@fontsource/anton-sc`, `@fontsource-variable/playpen-sans`), `Road.ts` (nhà phố InstancedMesh, biển neon, cột đèn, graffiti chữ ngẫu nhiên, vùng trống ngã tư), `ObstacleMeshes.ts` + `Obstacle.ts`, `Pickup.ts` (cọc tiền GLB), `AudioSystem.ts` (Web Audio SFX + `public/music/bg.mp3` chỉ phát khi vào chạy).
- **Phase 9 (Cutscene + Polish)**: `CutsceneSystem.ts` in-engine (`CS0` bà đi bộ bị giật túi → công an từ lề leo lên xe đuổi, `CSGT_INTRO` camera di chuyển ngừng gen vật cản không đếm giờ, `CS2`, `CS3`, `CS4`, `CS5a` ngã xe văng người, `CS5b`), cài đặt (âm thanh/rung/chất lượng), hướng dẫn lần đầu, thẻ chia sẻ kết quả PNG, xử lý `webglcontextlost`, meta Open Graph.
- **Gói phản hồi gameplay**: 13 segment (bao gồm chuỗi xe tải lướt nóc `rampTruck` + `containerTruck`, ngã tư `crossroad`, thùng phuy `barrels`, cột điện đổ `fallenPole`/`brokenPole`), súng phóng lựu bay chậm từ đúng vị trí xe cướp, cướp chạy xa hơn ở Áp sát, 2 xe CSGT hộ tống, xe CSCĐ cầm khiên có thời hạn ở cả 2 chế độ, bỏ toast giữa màn, ánh sáng đêm sáng rõ hơn.

### Kiểm tra
- `npm run validate:segments`: 13 segment, 0 lỗi.
- `npm run lint`: 0 lỗi, 0 cảnh báo.
- `npm run build` (`tsc -b && vite build`): pass sạch.

---

## Merge `origin/main` (Phase 7 của đồng đội) vào `feat/phase-7-9-polish` (2026-12-02)

Hai bên cùng làm Phase 7. Nền giữ bản của nhánh này (đã có đủ 7 → 9 + model 3D, cutscene, âm thanh), áp lại kiến trúc tốt hơn từ phía đồng đội:
- **Mode strategy** (`src/modes/`): `CasualMode` / `EndlessMode` là class cài `ModeStrategy` (`src/modes/ModeStrategy.ts`), tự giữ segment picker + cấp nâng cấp buff. `PhaseSystem` bỏ hẳn phần chọn segment, chỉ còn đồng hồ / tốc độ / gap. Công thức cân bằng tách thành `CasualBalance`, `EndlessBalance` (hàm thuần).
- **`UpgradeSystem.getCards()`**: dữ liệu thẻ cho UI. Màn Nâng cấp hiện đủ 10 vạch cấp, thời lượng "hiện tại → sau khi nâng" và dòng "Chỉ áp dụng trong Endless" (đúng tiêu chí Phase 7).
- **Phím debug** của đồng đội: `M` (+5.000.000đ vào ví), `N` (Endless: nhảy lên vòng 13, 40 m/s).
- Bỏ `src/ui/Dialogue.ts` (hộp thoại EV-CSGT 10s đã được thay bằng cutscene camera) và sự kiện `endless:stageChange` không còn ai dùng.
- Giữ `Storage` có version của nhánh này (cùng key `cd141.save`, có thêm `tutorialSeen`, `settings`), vẫn migrate từ các key `cd141.*` cũ.
- `vite.config.ts`: `base` đổi sang `'./'` (đường dẫn tương đối) để thư mục `dist` mở được ở mọi server tĩnh lẫn GitHub Pages; model/nhạc vẫn tải qua `import.meta.env.BASE_URL`.

---

## Cường hóa game (nhánh `feat/cuong-hoa-game`, 2026-12-02)

### Đã làm
- **Sửa lỗi**: NPC trong cutscene không còn đi lùi (hướng mặt theo chiều di chuyển); chơi lại không còn giữ tư thế nghiêng (dừng hẳn mọi clip, `AnimationController.hardReset`); cột điện đổ **từ trên xuống** (trước đó xoay ngược từ dưới đất lên); ngã xe có **slow-motion**.
- **Bất tử không kèm hút tiền**: trong lúc CSGT Dọn đường, Máy hút bụi tạm dừng (không hút, không trừ thời gian); bộ đếm pity không xếp CSGT và Máy hút bụi sát nhau.
- **Xe NPC chạy thật** (`TRAFFIC`): công thức "điểm gặp" z = zThiếtKế + k·kẹp(zNgười − zThiếtKế) nên lúc chạy ngang qua xe vẫn đúng vị trí thiết kế. Xe chạy cùng chiều (k = 0,22); **xe ngược chiều** (k = −0,35, quay đầu, đèn pha hướng về người chơi) qua `"dir": "oncoming"` hoặc tự động ở pha Áp sát. Xe nào có quãng chạy cắt vật cản khác cùng làn thì tự đỗ (bật đèn khẩn cấp). Xe tải cũng chạy, tiền/buff trên nóc chạy theo xe.
- **Mô hình xe dựng lại** (`VehicleMeshes.ts`): thân ô tô đùn theo mặt cắt (vòm bánh, capo, kính lái nghiêng), kính hông, lốp + la-zăng quay, đèn pha/hậu, gương, biển số; xe buýt / **xe khách** bo tròn, dải cửa sổ, bảng LED tuyến. Loại mới: `sedan`, `coach`.
- **Cầu vượt** (`overpass`): mặt cầu cao 5,6 m + trụ chặn mọi làn trừ 1 cửa; validator bắt buộc trống 28 m sau chân cầu để kịp thấy vật cản phía trước.
- **Người đi bộ sang đường** (`pedestrian` + `enter`): bước ra từ vỉa hè rồi khựng lại giữa làn.
- **Ngã tư không còn trống**: nhà phố 4 góc + dọc 2 bên đường ngang, biển hiệu, cột đèn.
- **Hiệu ứng hạt** (`FxSystem`, 3 draw call): tia lửa, nổ (chớp lửa + khói + mảnh vỡ), bụi, tiền bay, kính khiên vỡ, tia điện; dùng cho bom/phóng lợn, ngã xe, cột đổ, cà gác chân khi chui, tiếp đất.
- **Cướp phá công trình** (`ThiefSabotage`): tông sập cột điện, biển quảng cáo (`fallenBillboard`, chui), giàn giáo (`scaffoldDebris`, nhảy), hất thùng phuy; vật đổ từ lề trái/phải xuống, mảnh vỡ văng ở mép đường. **Biển cảnh báo trên làn** (`HazardWarning`): mũi tên lên = NHẢY, xuống = CHUI, ! = NÉ; vạch sơn mũi tên vàng/xanh trên mặt đường trước vật cản.
- **Map**: thêm 18 segment (tổng 31), có đoàn **container 240 m** (nhảy nối 5–11 thùng xe, khe nhỏ tự chạy qua, khe 8–10 m phải nhảy), xe tải 2 làn so le, cầu vượt, xe ngược chiều, người sang đường. Segment dài 120/240/360 m. Validator gộp chuỗi xe tải cùng làn (khe ≤ 12 m) thành 1 khối.
- **Nhịp nhanh hơn**: làn hẹp 2,2 → 2,0 m; P1 16→30 m/s, P2 31 m/s; Endless 18 m/s +2/vòng, trần 44; Áp sát ném 2,6s → 1,7s, 25s cuối ném đôi; Endless nhịp ném gốc 2,8s, tối thiểu 1,2s.
- **Buff dạng icon SVG** (bộ Lucide, ISC): HUD là huy hiệu tròn có **viền thu dần** thay đếm giây (nhấp nháy khi sắp hết, mờ khi tạm dừng); icon buff trên đường là sprite tròn màu dễ nhìn.
- **CSCĐ đổi chỗ**: xe CSCĐ chạy đúng vị trí xe chính cầm khiên (nhảy/lên nóc theo), xe chính lùi ra sau 2,8 m (chỉ hình ảnh, hitbox giữ nguyên).
- **Đồ họa nâng cao** (`GraphicsSystem`): bóng đổ động theo người chơi, bloom, độ sâu trường ảnh; Cài đặt có Đồ họa Thấp/Vừa/Cao + bật/tắt từng mục (mức Thấp tắt hết hậu kỳ, giảm hạt).
- **Vỉa hè sống động**: biển hiệu / poster **quét thư mục** `src/assets/signs/building` và `src/assets/signs/wall` (xem README trong đó), NPC đứng xem / đi dạo / vẫy tay cổ vũ, quán cóc ghế nhựa, xe máy đỗ, cây xanh, thùng rác.
- **Hệ thống thay âm thanh tự động**: thả file vào `src/assets/audio/sfx|voice|music` rồi build là file thật thay tiếng tổng hợp; lồng tiếng cutscene theo mã thoại tự sinh (`cs0_1`, `csgt_intro_2`...). Danh sách khoá + lời thoại: `src/data/audio-manifest.json`; `npm run audio:manifest` sinh `docs/AUDIO.md`.
- **Link CLB + hồi sinh**: `CLUB.URL` trong `config.ts` hoặc biến build `VITE_CLUB_URL`. Lần đầu ngã xe mời mở trang CLB → bấm mở = hồi sinh ngay (dọn vật cản 60 m, bất tử 2,5s) và giữ quà "1 lần hồi sinh mỗi ván" cho các ván sau; từ chối thì không mời lại.

### Giả định đã chọn
- "Phase 3 cho cướp xa" hiểu là pha Áp sát (ném đồ) — đã làm ở đợt trước; đợt này tăng nhịp ném theo yêu cầu.
- Tốc độ / nhịp ném / bề rộng làn đổi khác GDD gốc theo yêu cầu "tăng tốc, tăng phản xạ". Validator vẫn kiểm khoảng cách hàng ở 28 m/s × 0,6s = 16,8 m (ở 31 m/s ≈ 0,54s phản xạ).
- Pha Áp sát: toàn bộ xe cộ trong segment tự thành **ngược chiều**.
- `CLUB.URL` để trống = tắt lời mời (khi `?debug=1` dùng link mẫu để thử). Cần điền link thật của CLB.
- Điện thoại mặc định tắt bóng đổ (mức Vừa), máy tính bật sẵn.

### Cần test trên máy thật
- FPS điện thoại tầm trung khi bật bóng đổ / bloom / DOF và khi đông NPC + xe chạy.
- Cảm giác nhảy nối đoàn container ở các tốc độ 16–31 m/s; độ khó xe ngược chiều ở Áp sát.
- Hiển thị biển hiệu SVG trên Safari iOS.

### Bổ sung: viền vật phẩm + phóng lợn nhanh (2026-12-02)
- Viền phát sáng (inverted hull, `src/systems/HighlightOutline.ts`, chạy cả ở đồ họa Thấp): đồ nguy hiểm viền **đỏ** nhấp nháy (thùng phuy, bom, phóng lợn, két bia); buff có **quầng viền xanh lá** nhạt quanh icon.
- Biển cảnh báo nháy 3 lần: ngoài lúc cướp ném / phá công trình / xe ngã tư lao ra, giờ hiện thêm khi tới gần thùng phuy (vật viền đỏ trong segment) ~1,7s trước.
- Phóng lợn lao nhanh (tương đối 34 m/s, trước là 10 m/s); bù lại cướp ngắm 0,9s, có biển cảnh báo nháy trên làn bị nhắm trước khi phóng.

### Đợt 3: UI mới, cinematic, thời tiết, nhiệm vụ, xếp hạng + feedback tester (2026-12-03)

**Sửa theo feedback**
- Cutscene không còn bị bỏ qua khi đang vuốt / bấm húc lúc chuyển phase: chỉ bỏ qua bằng nút "Bỏ qua ›" riêng (khoá 1,2s đầu) hoặc Esc / Enter (không dùng Space).
- Phụ đề cutscene gọn kiểu điện ảnh (letterbox mỏng, thẻ tiêu đề giữa màn, chữ gõ dần), mỗi shot tự kéo dài cho đủ thời gian đọc (`CUTSCENE`).
- Bom rơi lên nóc xe tải thì nổ trên nóc; đang chạy trên nóc thì bom dưới đường không trúng. Đang lướt nóc / điểm rơi khuất sau thùng xe → cướp chỉ phóng lợn.
- Vật cản do cướp phá: dấu chấm than nháy 3 lần đúng chỗ ~0,9s trước khi vật đổ.
- Phóng lợn tương đối 42 m/s (ngắm 0,9s có biển cảnh báo). Âm thanh quăng đồ rõ hơn, còi hụ CSGT lặp trong lúc Dọn đường, rồ ga + còi phanh khi 2 xe CSGT phóng tới, còi phanh ngã tư to hơn.
- Phase 1 rút còn 90s (nghỉ mệt giây 35 & 70, đổi khu vực giây 45).
- Đồ họa Thấp nhẹ hơn: tắt đèn đỏ động đuôi xe cướp, bớt người vỉa hè (4), bớt hạt.

**Cảnh & đồ họa**
- Cảnh tối hơn (exposure 1,0, ánh sáng nền giảm, nhà bớt tự phát sáng); đèn xe / đèn rào có quầng sáng nhẹ (`GlowSprite`). Cây có tán nhiều chùm + cành.
- Thời tiết ngẫu nhiên mỗi ván (`WeatherSystem`): quang đãng / mưa (đường ướt bóng loáng) / giông có sét / sương mù; tiếng mưa & sấm (thay được bằng `sfx/rain`, `sfx/thunder`).

**UI mới** (`src/ui/`)
- Menu gọn: thanh trên (tên cán bộ, ví, cài đặt), logo, nút CHƠI to + hàng nút tròn (Xếp hạng, Nhiệm vụ có chấm đỏ, Nâng cấp, Credit). CHƠI → hộp chọn THƯỜNG / ENDLESS.
- Hộp thoại dùng chung bật nảy (`Modal`), âm thanh UI (pop, tích nảy số, đóng dấu — thay được bằng `sfx/ui_click`, `tick`, `stamp`).
- Màn kết quả: tiêu đề + sao, ĐIỂM số to chạy dần kèm tiếng nảy số, 3 ô thống kê, hoạt cảnh "KHO BẠC NHÀ NƯỚC — ĐÃ NỘP" (đóng dấu rồi ví chạy số), hạng toàn quốc, nút Chơi lại / Menu / Xếp hạng / Chia sẻ. Phía trên là cảnh 3D: bắt được thì CSHS vui mừng cạnh tên cướp nằm gục, không thì CSHS đứng thở dài.
- Tạm dừng: nút ❚❚, Esc / P, nút Back điện thoại (history). Chơi tiếp thì thời gian tăng dần 0,1 → 1 (`PAUSE`).
- Nhiệm vụ hằng ngày (3 nhiệm vụ / ngày, đổi lúc 0h) + 11 thành tựu, bấm Nhận để cộng tiền (`src/data/missions.ts`).
- Bảng xếp hạng mockapi (`LEADERBOARD` trong config): đặt tên cán bộ (được trùng, id sinh theo timestamp), mỗi cán bộ 1 bản ghi điểm cao nhất trộn Thường + Endless kèm cờ chế độ.
- Credit chỉnh trong `src/data/credits.ts`. README âm thanh tự sinh trong `src/assets/audio/**` (`npm run audio:manifest`, tự chạy trước `dev` / `build`).

**Cinematic**
- Menu: phố xuất phát có đồn công an phường (cờ đỏ sao vàng), ông chú hút điếu cày vàng bên bàn trà đá, hội uống trà đá, sinh viên giải code ở gian MPC; máy quay luân phiên các góc (luôn thấy con đường).
- Cảnh mở đầu nối tiếp đúng góc máy menu: giữ góc, 1 xe máy vụt ngang → 1 trong 5 tình huống bị cướp ngẫu nhiên (ví, balo sinh viên, điếu cày vàng, "cậu Vàng" — chó Shiba, điện thoại) có slow-motion lúc giật → cướp cười bỏ chạy → CSHS từ đồn chạy ra leo lên xe → lấy đà rẽ chữ S ra đường chính.
- Cảnh kết (Thường, bắt được): húc hông → 2 xe drift tóe lửa (slow-mo) → lao vào, chớp trắng → cướp nằm gục, chi viện ập tới → voucher MPC rơi lả tả (cận cảnh) → CSHS tới gian MPC mua bánh tráng → "NHIỆM VỤ HOÀN THÀNH".

**Giả định / cần làm thêm**
- Bảng xếp hạng cần tạo resource `leaderboard` trên mockapi (trường: playerId, name, score, mode, updatedAt). Chưa có resource thì bảng hiện trống, gửi điểm báo "chưa sẵn sàng" — game vẫn chạy.
- Model chó, balo, điếu cày, đồn công an, voucher dựng bằng code (chưa có GLB).
- Cần test máy thật: FPS khi mưa + bóng đổ, cảm giác tạm dừng / chơi tiếp, bố cục menu & màn kết quả trên các cỡ màn hình.

### Đợt 4: camera, CSCĐ lan sóng, cướp biết né, tự chơi, nhạc theo ngữ cảnh, map dày hơn (2026-12-03)
- Camera ngẩng lên 3° (`CAMERA.PITCH_UP_DEG`).
- CSCĐ hộ tống chạy ở vị trí đầu, xe mình lùi sau (`BUFF.CSCD_PLAYER_BACK_Z`) và lặp lại động tác trễ `BUFF.CSCD_FOLLOW_LAG` giây (nhảy / chui / đổi làn kiểu lan sóng).
- Xe cướp lái như người thật: nhìn trước chọn làn thoáng, nhảy vật thấp, cúi vật treo, leo dốc & chạy trên nóc xe tải.
- Cài đặt → mẹo "Tự chơi" (`AutoPilot`): bot tự lái, ván không tính điểm, tiền, nhiệm vụ, xếp hạng (màn kết quả ghi "TỰ CHƠI — KHÔNG TÍNH ĐIỂM").
- Nhạc theo ngữ cảnh, chuyển bài có fade: `menu`, `intro` (cảnh mở đầu), `phase1` / `phase2` / `phase3` (thiếu file thì dùng `bg`), `crash_slowmo` (té xe), `win`, `lose`. Chỉ cần thả file vào `src/assets/audio/music/` đúng tên khoá. Thiếu win/lose thì dùng tiếng tổng hợp; thiếu menu/intro thì im lặng.
- Map dày hơn: 64 segment (thêm 33). Các đoạn băng thùng xe có 2 làn xe tải song song so le (không còn chỉ 1 hàng), làn còn lại rải vật nhảy/chui; khoảng cách hàng 17–25 m tuỳ độ khó.
- Segment giãn theo tốc độ (`SEGMENT.STRETCH_*`): trên 24 m/s khoảng trống giữa các hàng nhân theo tốc độ / 24 (tối đa x1,6), bố cục trong mỗi hàng (kể cả chuỗi xe tải) giữ nguyên → thời gian phản xạ không đổi khi chạy nhanh.
- Sửa 4 segment cũ vi phạm luật (chặn kín 3 làn / 2 hàng quá sát), trước đó game sẽ báo lỗi khi nạp.

**Giả định**: segment mới sinh bằng script theo luật (đã qua cả 2 bộ kiểm tra); độ khó cảm nhận cần chỉnh tay sau khi chơi thử.
**Cần test máy thật**: độ dày map ở Phase 2 / Endless tốc độ cao, bot Tự chơi, cảm giác CSCĐ lan sóng, chuyển nhạc khi có file thật.

### Đợt 5: phản hồi chơi thử (2026-12-03)
- Bỏ vòng xanh dưới chân (vòng hút Máy hút bụi). Cảnh mở đầu: nạn nhân đi sát mép vỉa hè, không đè ông chú điếu cày.
- Chạm nhẹ góc cạnh lúc đổi làn (chồng ngang < 45% bề ngang xe) → bật về làn cũ, choáng 0,5s, tụt tốc rồi hồi (`COLLISION.GRAZE_*`), không thua.
- Buff mới "Nhân đôi tiền" (15s, x2 tiền nhặt, cọc tiền trên đường tách đôi bật nảy; nâng cấp Endless; debug phím B).
- Khiên CSCĐ làm lại: tấm polycarbonate cong, viền cao su + viền sáng, chữ CẢNH SÁT / CƠ ĐỘNG + huy hiệu, đọc xuôi từ máy quay.
- Nút tạm dừng nằm ở ô đầu hàng trên HUD (không đè điểm). Camera ngã xe không lọt vào nhà; camera màn kết quả xa hơn.
- Cột đổ / công trình do cướp phá: hiện ngay lúc cảnh báo, chao đảo rồi đổ trong 0,85s.
- Cầu vượt thành cầu cạn metro: tàu 3 toa chạy ngang, qua đúng lúc người chơi chui dưới cầu.
- Cảnh "cậu Vàng" dùng `public/models/mrgold.glb`; sửa hộp hướng dẫn biến mất ngay trên mobile.

**Cần test máy thật**: cảm giác choáng khi cạ, khiên mới, tàu metro, bố cục nút tạm dừng trên các cỡ màn hình.

### Đợt 6: Phase 3 đánh gậy, cảnh kết trượt ngang (2026-12-03)
- Hết Phase 2: đường dọn trống, 2 xe vẫn chạy; CS3 áp sát song song nhìn nhau, CSHS rút gậy baton (gậy đeo hông ẩn đi) và quất thử 1 nhát.
- Phase 3: cướp chạy song song bên phải (`PHASE3_SIDE_X`), mỗi lần chạm CSHS vung gậy (xoay cánh tay phải bằng code), cướp loạng choạng dạt ra, tóe lửa, chữ BỐP!/CHÁT! bật lên trên đầu. Âm thanh `sfx/baton_hit`.
- Khung đánh cướp làm lại: thẻ kính mờ gọn ở đáy màn hình (nhãn + đồng hồ đỏ nhấp nháy khi < 3s, thanh 10 nấc, số lần).
- Cảnh kết: cú trượt ngang dài — máy quay sát mặt đường phía sau, xe bẻ lái nghiêng trượt, vệt đèn hậu đỏ kéo dài, khói lốp, tóe lửa, tiếng lốp rít (`sfx/screech`).
- Debug 1/2/3: vào cuối phase trước rồi chạy cutscene chuyển phase như khi chơi thật.
- CS2 chạy tiếp trên đường trống (commit của đồng đội) được giữ nguyên; CS3 dùng cùng cơ chế "thế giới vẫn chạy" (`CutsceneSystem.liveWorld`).

**Cần test máy thật**: hướng vung gậy có đúng phía cướp không (xoay theo trục Z thế giới), vị trí gậy trong tay, nhịp chạm nhanh.

### Đợt 7: Phase 2 chỉ còn đồ cướp ném (2026-12-03)
- Phase 2 (Casual & nhịp Áp sát của Endless) KHÔNG sinh vật cản segment nữa (vẫn có tiền, cầu vượt / ngã tư làm cảnh). Mọi chướng ngại đến từ tên cướp.
- Mỗi đợt ném 2–3 món, mỗi món 1 làn (`PHASE_2.VOLLEY_*`): 2 món chừa 1 làn trống (ưu tiên khác làn đang đứng); 3 món phủ cả 3 làn nhưng luôn có 1 túi đinh / két bia để nhảy qua. 25s cuối tỉ lệ đợt 3 món tăng. Các món chờ cùng thời gian ngắm dài nhất trong đợt rồi rời tay lệch nhau 0,08s.
- Cột điện / công trình đổ vẫn có ở Phase 2 (như bom ném trúng làm đổ): chỉ xảy ra khi không có đồ đang bay, và hoãn đợt ném kế tiếp 2,8s để không chặn kín đường.
- Hết Phase 2 sang 3 dùng CS3 "thế giới vẫn chạy" (đợt 6).

**Giả định**: Endless nhịp Áp sát cũng theo cơ chế mới cho thống nhất.

### Đợt 8: Cảnh kết mới, Phase 2 đa dạng, cảnh thua (2026-12-03)
- Cảnh kết (CS4) viết lại liền mạch với Phase 3: (1) vẫn chạy song song, nhát gậy cuối quay chậm + chớp trắng → (2) cướp mất lái, xe đổ nghiêng trượt tóe lửa, người văng về trước, bao tiền bung → (3) CSHS trượt ngang chặn đầu (vệt đèn hậu) → (4) xuống xe "Nằm im!", gọi bộ đàm, chi viện hú còi ập tới (BẮT GỌN!) → voucher → quầy MPC. Cả đoạn diễn ra phía trước điểm thắng (gốc B = oz − 12,8; cảnh nền kết quả dùng cùng gốc).
- Không hiện tên/tiêu đề giai đoạn: bỏ tiêu đề "GIAI ĐOẠN 2/3", "TRUY ĐUỔI!" trong cutscene; đồng hồ HUD chỉ hiện mm:ss (Endless: "VÒNG n · mm:ss").
- Phase 2:
  - Biển cảnh báo: két bia cũng hiện NHẢY (trước đó hiện NÉ nên đợt 3 món trông như không có đường thoát).
  - Đồ ném mới: thùng phi lăn về phía người chơi (`rollingBarrel`), bao cát (`sandbags`) — cướp hất xuống thành vật cản thật, đều nhảy qua được.
  - Sự kiện đường phố (`StreetEvents`, xen giữa các đợt ném): xe ngược chiều bị cướp ném bom mất lái xoay ngang chặn 2 làn (luôn gồm làn đang đứng, chừa 1 làn) hoặc người dân sang đường bước ra làn sát lề (tận dụng cơ chế người đi bộ cũ).
  - Không có vật cản segment thì tiền nằm sát mặt đường (không còn lơ lửng chỗ vật cản cũ).
- Cướp tông công trình (cột điện…): xe loạng choạng, người chúi về trước rồi mới lấy lại thăng bằng (mọi chế độ).
- Cảnh thua: đồ ném biến mất khi trúng; vật cản quanh chỗ ngã ẩn đi trong cảnh nền; chiến sĩ khom lưng cúi đầu, lắc đầu tiếc nuối sau mỗi tiếng thở dài.
- Nhân đôi tiền: cọc thứ 2 bật lên chồng dọc trên cọc gốc (như cọc tiền) thay vì tách ngang.

**Cần test máy thật**: nhịp sự kiện đường phố (`PHASE_2.WRECK_*`, `STREET_CROSSER_CHANCE`), tốc độ thùng phi lăn, góc máy cảnh kết, hướng cúi đầu của dáng tiếc nuối.

### Đợt 9: Phase 2 dày hơn, máy quay cảnh thắng (2026-12-03)
- Phase 2 náo động hơn: nhịp ném 2,1s → 1,35s (Endless gốc 2,3s), đợt 3 món 50% (25s cuối 75%), sự kiện đường phố mỗi 5–8s (lần đầu sau 4s), thời gian nhường giữa các sự kiện 2,2s.
- Pha ném đồ vẫn giữ vật cản CHUI của segment (biển treo, barie, dây phơi) và xe ngã tư lao ra (cảnh ngã tư đã có sẵn) — các vật cản khác vẫn tắt.
- Cảnh nền thắng: máy quay đứng phía trước lệch lề trái nhìn về quầy MPC, CSHS quay về phía máy — cướp + chi viện ở xa phía sau, không còn che.

**Cần test máy thật**: độ khó Phase 2 mới (có thể quá dày ở 25s cuối).

### Đợt 10: Đảm bảo đường né, vạch ngắm, súng (2026-12-03)
- Đợt ném xét vật cản map (vật chui, xe ngã tư / người đi bộ đang chờ, xe mất lái, cột đổ) trong vùng từ trước mũi xe tới quá xe cướp 35 m (`SegmentManager.busyLanes`): có 1 làn bận → chỉ ném 1 món vào làn trống, còn ≥ 1 làn sạch; ≥ 2 làn bận → hoãn 0,4s rồi thử lại. Sự kiện đường phố cũng chỉ xảy ra khi làn thoát không có vật cản map.
- Phóng lợn: dải đỏ mờ nhấp nháy trên mặt đường dọc làn bị ngắm, từ lúc ngắm tới khi bay qua.
- Súng mới (`gun`): cướp ngắm 0,8s (tia laser đỏ mảnh nháy nhanh), bắn loạt 3 viên vạch sáng thẳng dọc 1 làn (70 m/s tương đối), chớp lửa đầu nòng + âm `sfx/gunshot` (có âm tổng hợp dự phòng). Phải đổi làn.

### Đợt 11: Khuôn viên ĐH Mở, cảnh hài bánh tráng, Phase 2 dài hơn (2026-12-03)
- Phase 2 dài 90s (Casual tổng 190s), ném dày hơn: 1,8s → 1,15s; sự kiện đường phố mỗi 4–6,5s.
- Cảnh kết + cảnh nền thắng: khuôn viên Trường ĐH Mở TP.HCM phía sau quầy MPC (`CampusProps.ts`): mặt tiền trắng – 2 tháp xanh, biển tên chữ vàng, vách kính xanh ngọc + lam xanh, mảng tường logo cách điệu + "HO CHI MINH CITY OPEN UNIVERSITY", mái sảnh, cột cờ, sân gạch, bồn cây; 7 sinh viên (balo) tụm 2–3 người quay nhìn tên cướp / quầy (quay phim, cổ vũ, vẫy tay, ăn bánh tráng cuốn).
- Hài: tên cướp văng khỏi xe trúng 1 sinh viên đang ăn bánh tráng cuốn — sinh viên ngã, cuốn bánh tráng bay vòng rơi trúng đầu tên cướp (shot 2b, thoại "mới cắn có một miếng!").
- Cô bán hàng MPC đứng cạnh quầy (không bị quầy che). Cảnh nền thắng ẩn 2 xe (CSHS / cướp đã xuống xe, không còn ngồi trên xe).

**Cần test máy thật**: bố cục trường trong khung hình cảnh nền thắng, hiệu năng khi hiện 7 sinh viên + toà nhà.

### Đợt 12: Tối ưu hiệu năng + cướp kêu la ở Phase 3 (2026-12-03)
- Tự hạ đồ hoạ (`PerfGovernor`): khi đang chơi mà FPS trung bình 2,5s < 48 thì hạ 1 nấc (nấc 1 tắt bloom/DOF + bớt hạt; nấc 2 độ phân giải 1x; nấc 3 tắt bóng đổ, bớt người đi đường, tắt đèn động phụ). Lối chơi giữ nguyên. Nấc đã hạ lưu `cd141.perfLevel`, lần sau bắt đầu thấp hơn 1 nấc để thử lại. `?debug=1` in log khi hạ nấc.
- Bỏ ép tính lại layout mỗi lần nhặt tiền / chạm Phase 3 (trước dùng `offsetWidth` để chạy lại animation → giật khi thao tác nhanh): dùng `getAnimations()` chạy lại; chữ BỐP! dùng lại 6 phần tử DOM thay vì tạo mới.
- Đổi cài đặt chỉ biên dịch lại shader khi bật/tắt bóng đổ thật sự đổi. Xương tay vung gậy tìm 1 lần rồi nhớ.
- Phase 3: tên cướp kêu la bong bóng thoại cạnh đầu ("Ui da! Đau quá anh ơi!", "Tha em đi mà!!", "Đừng đánh mặt, mai em đi phỏng vấn!"...), mỗi ~1,1s một câu, không lặp câu vừa nói.

- Sửa: cảnh nền thua đầu chiến sĩ xoay vòng liên tục (clip Idle không có track cho xương đầu/cổ nên phép xoay thêm bị cộng dồn mỗi khung) — giờ nhớ tư thế gốc, mỗi khung trả về gốc rồi mới xoay; trả lại tư thế khi rời cảnh.

### Đợt 13: Map nối map + đoàn xe tải dài (2026-12-03)
- Segment JSON có thể khai báo `"next": "<id>"` (bắt buộc nối ngay sau) và `"chainOnly": true` (không bao giờ đứng 1 mình). Lúc tải, chuỗi được ghép thành 1 segment dài (id `a+b+c`, tối đa 4 đoạn) rồi mới kiểm tra luật → chỗ nối KHÔNG cần 10m trống, đoàn xe tải chạy xuyên qua được. Luật biên 10m vẫn áp cho đầu/cuối cả chuỗi. Cả validator TS (`composeSegmentChains`) và `scripts/validate-segments.mjs` đều hiểu chuỗi; `&seg=<id>` nhận cả id 1 đoạn trong chuỗi.
- 14 file mới → 6 chuỗi "đường trên nóc": `city-skyway` (480m), `residential-skyway` (480m), `city-highway` (720m, 2 đoàn so le trái/phải), `residential-highway` (720m), `city-skyway-easy` / `residential-skyway-easy` (360m, độ khó 1). Đoàn xe liền nóc, cứ 4–5 xe lại có 1 xe dốc để leo lại nếu rơi; tiền + cọc 500k + buff trên nóc; dưới đất 1 làn toàn vật nhảy/chui, 1 làn xe cộ.
- Tổng: 78 file → 70 segment chơi được; kiểm tra cả bản giãn 1,3x / 1,6x: 0 lỗi.

### Đợt 14: Ảnh chia sẻ mới (2026-12-03)
- Ảnh chia sẻ 1080×1350 (4:5) vẽ trong `src/ui/ShareCard.ts`: nền là khung hình 3D cảnh kết quả chụp trực tiếp từ canvas WebGL (CSHS, cướp, quầy MPC, trường...), viền tối + chuyển màu xuống bảng thành tích; logo CHIẾN DỊCH 141, dấu kết quả đóng nghiêng (BẮT GỌN! / NGÃ XE / CƯỚP TẨU THOÁT), tên cán bộ + chế độ + sao, điểm lớn, 3 ô Quãng đường / Thu hồi / Né đòn, chân thẻ dải vàng đen + tên CLB. Không chụp được cảnh 3D thì vẽ nền phố đêm thay thế.

### Đợt 15: Đoàn xe tải so le + trả lại đồ bị cướp (2026-12-03)
- 14 file chuỗi xe tải sinh lại: thay đoàn xe 1 làn dài bằng **cụm 2–3 xe** (xe dốc đầu cụm), các cụm **so le giữa 2 làn** và gối lên nhau 10–16 m để bay ngang sang nóc làn bên. Cứ 2 cụm có 1 quãng đất trống 34–50 m. Số xe tải giảm khoảng một nửa. Làn còn lại chỉ có vật nhảy/chui, chuỗi không còn xe cộ.
- Thùng trong cụm cách nhau 8,5–11 m (phải nhảy; ban đầu 5–7,5 m nhưng 1 cú nhảy vượt quá 2 thùng). Nhảy từ nóc xe tải cao hơn: `PLAYER.ROOF_JUMP_HEIGHT` 2,6 m, bay khoảng 0,9 s. Mép trước nóc thùng có vạch vàng–đen báo chỗ nhảy. Bot "Tự chơi" dò thùng kế xa hơn.
- Kiểm tra segment: hàng có xe tải được kiểm bằng **hành lang mặt đất liền mạch** (`groundCorridorBlockedAt`; đổi làn dưới đất cần ≥ 6 m song song). Quy tắc cũ "không chặn cứng cả 3 làn" chỉ còn áp cho hàng không có xe tải.
- Cảnh kết:
  - Món đồ bị cướp ở cảnh mở đầu nằm trên xe cướp suốt ván (bỏ qua cảnh mở đầu vẫn có).
  - Khi xe cướp ngã, món đồ văng ra lề đường, rồi có shot trả đồ: chủ chạy tới nhặt lại và cảm ơn.
  - Nếu là chó: cậu Vàng chạy tới tè vào tên cướp đang nằm rồi về với anh Tú.
- Cần test máy thật: độ khó nhảy nối thùng ở 16 m/s, khung hình shot trả đồ.

### Đợt 16: Màn hướng dẫn, nóc xe tải dễ bám, Phase 2 dồn dập (2026-12-03)
- **Màn hướng dẫn lần đầu** (`src/systems/TutorialSystem.ts`, `src/ui/TutorialOverlay.ts`, đường riêng `src/data/tutorial/*.json`):
  - Lần đầu bấm chơi thì hỏi "HỌC CHƠI (1 PHÚT)" hoặc "BỎ QUA". Hộp chọn chế độ có nút "HƯỚNG DẪN CHƠI" để học lại.
  - 5 bài: đổi làn → nhảy → chui → tiền & buff (khiên CSCĐ) → xe tải (lên dốc, nhảy nối thùng).
  - Vật cản tới gần mà chưa né thì game chạy chậm (x0,12) và hiện gợi ý thao tác; làm đúng thì hiện "CHUẨN!" rồi chạy tiếp.
  - Tốc độ cố định 15 m/s, đồng hồ đứng, bất tử, cướp không phá đường, không lưu điểm, tiền, nhiệm vụ hay xếp hạng.
  - Xong thì chọn "VÀO CHIẾN DỊCH" hoặc "VỀ MENU".
  - `npm run validate:segments` kiểm tra cả thư mục tutorial.
- **Nóc xe tải:** đang bay mà chạm mép nóc (thấp hơn mặt nóc ≤ `PLAYER.AIR_CLIMB` 1,0 m, kể cả lúc đổi làn ngang sang) thì bám lên chạy tiếp thay vì thua. Đứng dưới đất tông hông xe vẫn thua.
- **Phase 2 dồn dập hơn:** nhịp ném 1,35s → 0,85s, Endless gốc 1,9s, tối thiểu 0,95s. Làn còn đồ ném đang bay xa (> 18 m) hoặc chờ rời tay cũng tính là kẹt khi lên đợt mới, để luôn chừa đường thoát.
- Sửa lỗi chơi lại vẫn hiện chữ "NGÃ XE!" ở cảnh mở đầu: cảnh mới bắt đầu thì xoá tiêu đề cũ.
- Cần test máy thật: cảm giác chạy chậm chờ thao tác, độ dài 5 bài (~40s), bám nóc xe tải có quá dễ không.
- Cảnh menu có xe cộ qua lại (`src/world/MenuTraffic.ts`, hằng số `MENU_TRAFFIC`):
  - 4 xe máy (cáo cưỡi xe) + 3 ô tô chạy 2 chiều theo luật đi bên phải: cùng chiều ở x = 0,6, ngược chiều ở x = −1,5, tránh chỗ xe CSHS đỗ.
  - Xe không chạy nhanh hơn xe trước cùng làn để không xuyên qua nhau.
  - Bấm chơi thì ngừng sinh xe mới; xe đang chạy tự đi hết rồi ẩn.
- Camera trên nóc xe tải: nâng theo độ cao mặt đỡ (cả dốc), cao thêm 0,9 m, lùi 1,2 m và nhìn xa thêm 5 m; đang bay giữa 2 nóc thì giữ độ cao (rơi xuống đất mới hạ). Nhảy dưới đất không còn nhún camera.
- Voucher + thoại cảnh kết gom vào `src/data/ending.ts` (VOUCHER.BADGE trên tấm voucher 3D, VOUCHER.DEAL_TEXT trong thoại, ENDING_LINES cho từng shot).

### Đợt 17: ĐH Mở, công viên Phù Đổng, easter egg huy hiệu OU, mưa ngập, tối ưu (2026-12-03, nhánh `feat/ou-easter-egg`)

Đã làm:
- Endless: chuyển pha Truy đuổi ↔ Áp sát qua đoạn đường trống (`breather`), đổi pha khi tới giữa đoạn; bỏ `clearAndRefillAhead` (hết nháy map). Segment mang cờ `suppressObstacles` riêng.
- Phố xuất phát: Trường ĐH Mở sát lề trái (vùng trống Road theo từng bên `addClearZone(..., side)`), trụ sở Công an phường làm lại chi tiết; xe cộ menu chỉ dùng vai có xe máy (trước đó vendor/shopkeeper không có xe → "lái xe vô hình").
- Vai `student` dùng `fox_sinhvien.glb` (đã đeo balo `ACC_BaloOU`); balo rời `item_balo_ou.glb` là món đồ bị giật.
- Cảnh kết thường: Công viên Phù Đổng; kết ngập nước: ĐH Mở cơ sở Nhà Bè + cột điện + sao chóng mặt. Sinh viên tự ngồi dậy (`AnimationController.playReverse`). Chó đứng 3 chân (`poseDogPee`, xoay xương `thigh.L`).
- Easter egg 5 huy hiệu OU (`BadgeSystem`), thời tiết `flood` (mặt nước dâng chỉ phủ lòng đường), cờ lưu `floodEnding`, phím debug F.
- Cài đặt: âm lượng hiệu ứng / nhạc (2 bus Web Audio); mặc định đồ họa THẤP (bản lưu cũ chưa có âm lượng được chuyển 1 lần sang THẤP).
- Tối ưu: bỏ PointLight trang trí (thay sprite quầng sáng, tránh biên dịch lại shader khi ẩn/hiện), ẩn đồn + trường khi rời phố xuất phát, nhân vật có xương bật lại frustum culling (vùng bao bind pose x2).
- Cutscene: nới FOV theo tỉ lệ màn hình dọc để thấy 2 bên.

Giả định:
- "Mưa, nắng, mưa ngập là 3 hiệu ứng random": giữ 4 kiểu thời tiết cũ, thêm `flood` (33%) khi đã mở easter egg, chỉ ở chế độ Thường.
- Pha Endless vẫn theo thời gian (60/30s) thay vì đếm 32 segment, để giữ HUD đếm giờ; đoạn trống dài max(120 m, 4,5 s chạy).

Còn lại / cần test máy thật:
- NGUYÊN NHÂN LAG CHÍNH: mỗi model cáo ~50k tam giác (skinned), 8 nhân vật ≈ 400k tam giác. Cần giảm lưới các `fox_*.glb` xuống ~8–12k (Blender Decimate ~0,2 giữ weight, hoặc `gltf-transform simplify`).
- Hướng balo rời `item_balo_ou` (giả định mặt trước +Z), khung hình cảnh kết 2 bối cảnh, mực nước, vị trí huy hiệu.

### Đợt 17b: phản hồi thêm (2026-12-03)
- Cảnh mở đầu: ẩn xe cộ phố khi cướp phóng tới (hết cảnh xe cướp đi xuyên xe).
- CS2/CS3: nhạc pha mới vào ngay đầu cutscene; dọn sạch xe, vật cản, tiền, buff, sự kiện đường phố trong lúc chiếu.
- Máy hút bụi gắn ở đầu xe (`BUFF.VACUUM_RIG_*`).
- Bảng xếp hạng: endpoint `taskforce141`; đủ `LEADERBOARD.MAX_RECORDS` (100) thì ghi đè bản ghi điểm thấp nhất (quét 1 lượt, không sort).
- Xe cấp cứu / cứu hoả ngược chiều tốc độ cao (`EmergencySystem`), luôn có khoảng né WARN_SEC 2 s.
- Huy hiệu OU chỉ ở Phase 1–2. Sao chóng mặt bám xương đầu, máy quay lùi xa hơn.
- Cảnh kết: xe cướp không còn đè lên bó vỉa, quầy / công viên / sinh viên đứng đúng mặt vỉa hè, voucher nằm phẳng trên đất (Euler `YXZ`).
- Cần test máy thật: cảm giác né xe ưu tiên ở tốc độ cao (Endless vòng cao), hướng xe ưu tiên, khung hình cảnh kết.

### Đợt 17c — Phase 3 đổi làn + debug không gửi điểm
- Phase 3 khó hơn: cướp lạng làn ngẫu nhiên (`PHASE_3.THIEF_HOLD_MIN/MAX`, càng đầy thanh càng lạng dày), chạy trước mũi xe 2,8→2,0 m. Người chơi vuốt / phím trái-phải đổi làn; chạm (TAP của InputManager, vuốt không tính) hoặc Space để đập; chỉ trúng khi cùng làn và cướp đã vào gần tâm làn (`HIT_TOLERANCE_X`), lệch làn hiện "HỤT!" không tính. Bot Tự chơi bám làn rồi đập.
- Debug (`?debug=1`): không ghi kỷ lục `bestOverall`, `LeaderboardApi.submitBest` bỏ qua (chỉ đọc bảng).
- Cần test máy thật: độ khó Phase 3 (30 nhát / 10s khi phải bám làn) — chỉnh `PHASE_3.*` nếu quá khó.
- Hướng dẫn: nút BỎ QUA góc phải (chặn lan sự kiện xuống input game); HUD thêm lớp `hud-tutorial` ẩn thanh trên (điểm, tiền, vòng, khoảng cách). Sửa kẹt bài 5: trước đây chỉ xong khi sang đoạn không phải bài học, nhưng đoạn đệm lại là bài 4 → chạy mãi; giờ cứ ra khỏi đoạn bài 5 là xong. Nút "Bỏ qua, vào luôn" ở hộp chọn lần đầu đổi sang chữ đỏ viền đỏ (trước trắng trên nền kem).

### Đợt 17d — Link CLB, ảnh chia sẻ, SEO
- Link CLB (`ClubLink`): PC mở tab mới; điện thoại + link Facebook mở app qua `fb://facewebmodal/f?href=…`, kèm nút "Mở bằng trình duyệt" nếu máy không có app. Bấm mở xong không chơi liền: hộp đổi sang "ĐÃ NHẬN QUÀ!", bấm "HỒI SINH & CHẠY TIẾP" mới hồi sinh (quà được ghi ngay lúc mở link).
- Ảnh chia sẻ: thua thì chụp bằng `PhotoCamera` đặt chéo phía trước nhìn vào CSHS (trước đây chụp khung đang chơi nên bị vật che nửa ảnh); thắng chụp khung cảnh kết. Ẩn khung hitbox debug khi chụp.
- SEO: thêm keywords, canonical, og:image/og:url/og:locale, twitter card; ảnh `public/og-image.jpg` chụp từ cảnh menu (headless Chrome) + tiêu đề. Đặt `VITE_SITE_URL` lúc build để link ảnh tuyệt đối (Facebook/Zalo cần).
- Cần test máy thật: mở app Facebook trên iOS/Android, góc chụp ảnh chia sẻ ở nhiều kiểu ngã.

### Đợt 18 — v1.3.0: hiệu năng, ngày/đêm, buff x2 EXP, Phase 3 dễ thở hơn
- Hiệu năng: "xuất tĩnh" khối dựng bằng code — `StaticBaker.bakeStatic` gộp mesh cùng vật liệu (vật cản, đồn CA, trường, công viên) lúc dựng, giữ riêng phần có hoạt ảnh / có tên. Bỏ model máy hút bụi (không tải `item_vacuum.glb` nữa; file vẫn để trong public/models).
- Ngày/đêm: `DayNightSystem` (trời, sương, đèn, mặt trời, đèn pha, giảm emissive ban ngày, quét lại vật mới mỗi 1,2 s); nút tròn trong hộp Chọn chế độ; phụ đề cutscene đổi cụm "đêm" (`adaptLineForTime`). Giọng đọc có sẵn chưa đổi theo giờ.
- Ban đêm: vật cản tự phát sáng nhẹ theo màu/texture (`SelfLight`, chỉ vật liệu Lambert/Phong dựng bằng code); ổ gà xám sáng + viền sáng. Phóng lợn to x1,6, cán cam phát sáng + quầng; đạn to gấp đôi + quầng vàng; vạch ngắm đậm hơn.
- Buff: x2 EXP (Endless, mọi điểm x2, pity 40 s / 55 s, nâng cấp được); nam châm hút tiền chạy cả khi đang CSGT (sửa bug), màu hồng; khiên CSCĐ nhỏ 70% + sát xe, xe mình lùi 5,2 m.
- Phase 3: 30 s, cướp giữ làn 1,6–2,8 s, lạng chậm (`THIEF_LANE_SPEED` 4); 2 sao cần còn ≥10 s.
- Cột điện đổ/gãy chặn 1–2 làn: 2 đầu "|" kéo sát mép làn bị chặn (trước đứng giữa làn trống mà không có va chạm).
- Tỉ lệ nhân vật `CHARACTER.SIZE` = 0,9. Mời ghé CLB mỗi lần ngã tới khi bấm mở trang.
- Hướng dẫn: bài 4 dừng hình giới thiệu buff (2 trang), cho chơi thử đủ 4 buff (khiên → nam châm → x2 tiền → CSGT, không chiếu cutscene CSGT); lần đầu vào Endless hiện trang x2 EXP.
- 17 nhiệm vụ / thành tựu mới (lách sát, điểm 1 ván, từng loại buff, ván ban ngày, quãng Endless, huy hiệu OU, hồi sinh).
- Emote: NPC đứng xem / sinh viên thỉnh thoảng vuốt tóc 💁 (xoay xương, không cần clip); cảnh kết thêm shot "ABSOLUTE CINEMA" (người xem 2 tay ôm đầu 🤯) sau cú drift, cả 2 bối cảnh.
- Cài đặt: tỉ lệ render 50–100%, khử răng cưa (tải lại trang), độ sáng 60–160%. Phiên bản 1.3.0 (`npm run version:patch|minor`) hiện ở góc menu + cuối Cài đặt.
- Đã tự kiểm: tsc, eslint, validate segments, build; chạy headless menu → bật ngày → Endless (hộp x2 EXP, buff) không lỗi console.
- Cần test máy thật: dáng tay vuốt tóc / ôm đầu (xoay xương chưa xem được trong headless), khung hình shot ABSOLUTE CINEMA, FPS sau khi gộp mesh, độ khó Phase 3 mới.
- Ban ngày (`DAY.LIGHTS_OFF`): tắt hẳn đèn pha xe + đèn hậu (PointLight) xe cướp và bỏ lượt hậu kỳ Toả sáng; dòng Toả sáng trong Cài đặt hiện "—" khi chơi ban ngày.

### Đợt 18b — Model nhẹ, va chạm thùng cao, camera chơi lại
- Model cáo nhẹ: `npm run models:lite` (`scripts/decimate-models.mjs`, meshoptimizer) giảm ~4 lần số tam giác các `fox_*.glb` ≥20k tam giác → `public/models/lite/` (file gốc giữ nguyên). `MODELS.LITE` = true dùng bản nhẹ; đặt false để quay về bản gốc. Headless Endless: ~371k → ~201k tam giác.
- Tắt vệt đèn loang trên mặt đường (`RENDER.ROAD_LIGHT_POOLS`).
- Ngã xe: bỏ mảnh vỡ khối vuông (chỉ còn tia lửa), mảnh vỡ chỗ khác nhỏ lại. Tông vật cản cao (≥1,3 m, vd. thùng xe tải) thì cáo văng ngang ra cạnh thùng, không bay xuyên qua (`crashTall`).
- Chơi lại: camera đặt ngay về đầu đường; shot nối góc máy cũ mà góc cũ xa hơn `CUTSCENE.FROM_CAMERA_MAX_DIST` thì nhảy thẳng (trước tua từ chỗ ngã về, lộ vùng chưa dựng). Dựng map xong thì biên dịch sẵn shader (`renderer.compileAsync`) để đỡ giật lần đầu gặp vật cản.
- Túi của cô Lan cầm trên tay được lật lại (quai trong lòng bàn tay, thân túi treo dưới) — cờ `userData.handFlip` trong `attachToHand`.
- Cần test máy thật: FPS điện thoại với model nhẹ, dáng túi trong cutscene.

### Đợt 18c — Cảnh kết ở công viên, đường đê có bụi cỏ, toàn màn hình
- Cảnh kết thường: trước đây vẫn đứng giữa dãy nhà phố (che công viên, shot ABSOLUTE CINEMA bị tường chắn). Giờ lúc hiện bối cảnh, đường đổi sang kiểu `park` (vỉa hè + bãi cỏ, không nhà, không quán vỉa hè / đám đông; bên trái có bụi cây) qua hook `setRoadBiome` của cutscene.
- Đường đê Phase 3 vẫn trống làn, thêm bụi cỏ + đá 2 bên (`ROAD.DYKE_PROPS_PER_SIDE`, InstancedMesh, không thêm draw call theo số lượng).
- Shot drift: nhìn vào giữa cú trượt, lùi máy + nới FOV để màn dọc không cắt bên phải.
- Voucher rơi xuống nằm phẳng (thứ tự xoay `YXZ`), trước bị cắm nghiêng chìm xuống mặt đường.
- Toàn màn hình (`src/services/Fullscreen.ts`): dòng trong Cài đặt + nút ở màn Tạm dừng, thử khoá màn dọc; iPhone Safari không hỗ trợ nên ẩn nút.
- Điện thoại cầm ngang: lớp phủ "Xoay dọc điện thoại để chơi" (CSS, `.rotate-hint`). Game không có bố cục màn ngang.
- Cần test máy thật: cảnh kết công viên, khung shot ABSOLUTE CINEMA / drift trên màn dọc, toàn màn hình Android.
- Bàn phím PC: bộ gõ tiếng Việt (Unikey/EVKey Telex) làm mất `e.code` và đổi 'w' → 'ư' nên WASD không ăn khi tắt CapsLock. Thêm dự phòng đọc theo ký tự `e.key` (kể cả dấu Telex ghép: sắc ← s, trăng/móc ← w, â ← aa, đ ← dd).
- Cú drift cảnh kết: khói lốp thưa / nhỏ / sát đất (trước dày đặc che hết người do máy quay thấp ngay sau xe); bọt nước kết ngập cũng giảm.
- Voucher cảnh kết: máy quay trước đặt sát CSHS nên thân người che kín khung → giờ hạ dần từ trên đầu tờ voucher. Shot drift: điểm nhìn bám theo xe đang trượt (luôn ở giữa). Cutscene trên màn dọc nới FOV hơn (`CUTSCENE.FOV_REF_ASPECT` 1,0, `FOV_MAX` 88) cho cảnh nhỏ lại, thấy đủ người.
- Menu DEV (`src/ui/DevMenu.ts`, nút đỏ trong màn Tạm dừng khi ?debug=1): bật/tắt bảng thông số, khung hitbox (layer `COLORS.DEBUG_LAYER`), bất tử; nhảy phase, thắng ngay, mưa ngập, vòng 13, +15 s, ngã ngay; nhận từng buff (cả x2 EXP ở Endless); cutscene tua x4 / bỏ qua mọi cảnh; +5 triệu. Bảng thông số gọn 3 dòng ở góc dưới trái.
- Tỉ lệ render: đồ hoạ THẤP trước đây cứng 1x điểm ảnh nên 100% vẫn mờ trên màn nét cao; giờ 100% = theo màn hình, trần `RENDER.LOW_PIXEL_RATIO` 1,5 (VỪA/CAO 2). Máy tự hạ đồ hoạ (PerfGovernor) nấc 2+ mới về 1x — hiện dòng "Đồ họa tự giảm nấc N" + nút ĐẶT LẠI trong Cài đặt.
- Tụt FPS lúc gặp vật cản lần đầu: lúc tải game tạo sẵn vật cản mọi loại có trong map (`SegmentManager.prewarm`, tối đa `SEGMENT.PREWARM_MAX` mỗi loại), render 1 lần để biên dịch shader + đẩy lưới lên GPU rồi trả về pool.
- Nhảy từ nóc xe tải: quãng bay tối đa `PLAYER.ROOF_JUMP_MAX_DIST` 15,5 m (chạy nhanh thì bay ngắn/thấp hơn, tối thiểu `ROOF_JUMP_MIN_AIR`) → mỗi cú đáp đúng thùng kế, không vượt 2 thùng. Giả định: chọn giới hạn quãng nhảy thay vì giãn khoảng thùng (đoàn xe so le 2 làn, giãn 1 làn sẽ lệch làn kia).
- Người sang đường: 50% đi thành cặp nối đuôi cùng làn (`PHASE_2.CROSSER_PAIR_*`).
- +24 segment (12 city, 12 residential; sinh bằng script như đợt trước) → 99 segment chơi được.
- Cần test máy thật: độ nét / FPS với tỉ lệ render mới, cảm giác nhảy nóc xe tải ở tốc độ cao, còn khựng lúc đầu ván không.

### Reset bảng xếp hạng (05/12/2026)
- `DATA_RESET` + `src/save/DataReset.ts`: từ 08:15 ngày 05/12/2026 (giờ VN), máy mở game lần đầu bị xoá sạch localStorage 1 lần (ví, nâng cấp, kỷ lục, cài đặt, tên), xoá trước rồi đánh cờ `cd141.dataReset`. Kiểm cả trước khi gửi điểm.
- Bảng xếp hạng ẩn bản ghi có `updatedAt` trước mốc. Dữ liệu trên mockapi do chủ dự án tự xoá.
- Giả định: mốc tính theo đồng hồ máy người chơi.
