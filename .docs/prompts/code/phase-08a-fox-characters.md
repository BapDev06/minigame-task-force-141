# PHASE 8a — Nhân vật cáo: biến thể vai + animation

**Mục tiêu:** thay khối hộp bằng model cáo cho mọi vai, chạy đúng animation theo trạng thái game. Làm TRƯỚC Phase 8.

**Đầu vào:** `src/assets/models/fox_base.glb`, `fox_anims.glb`, `fox_props.glb`, `bikes.glb` (spec ở `prompts/art/A1-fox-variants.md`, danh sách clip ở `prompts/art/A2-animations.md`). Thiếu file nào thì dùng model cáo gốc hiện có cho mọi vai và ghi vào PROGRESS.md.

## Cần làm
1. `src/data/roles.json`: cấu hình từng vai `cshs | thief | csgt | cscd | shopkeeper` — màu lông (material `fur`), danh sách mesh trang phục bật, props theo socket, loại xe (hoặc không xe). Đổi model của một vai sau này chỉ cần sửa file này / thay glb.
2. `src/characters/CharacterFactory.ts`: load `fox_base.glb` một lần, tạo nhân vật theo vai bằng `SkeletonUtils.clone`, áp màu lông, ẩn/hiện mesh trang phục, gắn props vào socket bone. Thiếu socket → gắn vào bone gần nhất và log cảnh báo.
3. `src/characters/AnimationLibrary.ts`: load `fox_anims.glb` một lần, chia sẻ AnimationClip cho mọi nhân vật (cùng skeleton, không retarget).
4. `src/characters/AnimationController.ts`: mỗi nhân vật một AnimationMixer.
   - API: `play(name, { loop, fadeIn = 0.12 })`, `playOnce(name, then = 'ride_idle')`, sự kiện `finished`.
   - Clip thiếu → fallback (`ride_idle` hoặc `stand_idle`) + cảnh báo 1 lần, KHÔNG crash.
   - Bộ ba start/loop/end (jump, duck) chạy nối tiếp tự động.
5. Map trạng thái game → clip (đặt trong `src/characters/animMap.ts`):
   | Trạng thái | Clip |
   | --- | --- |
   | Player Run | ride_idle |
   | LaneChange trái/phải | ride_lean_left / ride_lean_right (one-shot) |
   | Jump | ride_jump_start → ride_jump_air → ride_jump_land |
   | Slide | ride_duck_enter → ride_duck_loop → ride_duck_exit |
   | Buff Dọn đường | ride_boost |
   | Khiên vỡ | ride_hit_react (CSHS) + shield_block (CSCĐ) |
   | Crash | ride_crash |
   | Phase 3 | ride_ram (CSHS) + wobble_hit (cướp) |
   | Cướp nghỉ mệt | rest_pant → rest_startle |
   | Cướp ném bom/đinh/két | throw_back |
   | Cướp bắn | shoot_back |
   | Cướp thỉnh thoảng | ride_look_back |
   | CSGT khi Dọn đường | direct_traffic, xen whistle_push |
6. Người lái gắn vào socket `seat` của xe; xe nghiêng theo đổi làn, nhún theo đường, bánh quay theo tốc độ (code, không phải clip).
7. Chuyển động thứ cấp bằng code: đuôi và tai lắc theo gió (spring đơn giản trên 2–3 bone đuôi, biên độ tăng theo tốc độ và khi đổi làn).
8. Hiệu năng: hàng CSGT dọc đường tối đa 6 bản skinned gần camera, phần còn lại dùng bản LOD tĩnh (pose `direct_traffic` frame đầu) bằng InstancedMesh. Update mixer của nhân vật ngoài màn hình thì bỏ qua.
9. Trang xem thử `?anim=1`: chọn vai + clip, phát/dừng, tốc độ, hiển thị skeleton — để kiểm tra model và clip mới mà không cần chơi.
10. Giữ nguyên hitbox AABB đã cân bằng từ prototype; mesh chỉ là hình ảnh.

## Không làm
Trang trí map, ánh sáng, UI, âm thanh (Phase 8); cutscene (Phase 9 dùng các clip P1).

## Tiêu chí nghiệm thu
- [ ] 5 vai hiển thị khác nhau chỉ từ một `fox_base.glb` + `roles.json`.
- [ ] Mọi thao tác vuốt có clip tương ứng, chuyển cảnh không giật (crossfade), không trễ input.
- [ ] Xóa một clip khỏi `fox_anims.glb` → game vẫn chạy, chỉ log cảnh báo.
- [ ] Trang `?anim=1` phát được toàn bộ clip của từng vai.
- [ ] 60fps trên điện thoại tầm trung khi đang Dọn đường (lúc đông nhân vật nhất).
