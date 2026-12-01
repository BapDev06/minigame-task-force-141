# PHASE 3 — Hệ thống segment + vật cản + va chạm

**Mục tiêu:** map ghép từ segment JSON thiết kế sẵn, có vật cản thật, vấp là thua và chơi lại được.

## Cần làm
1. Định nghĩa schema (TypeScript type + validate lúc load):
   ```ts
   {
     id: string; biome: 'city' | 'residential'; difficulty: 1 | 2 | 3; length: 120;
     obstacles: { type: string; lane: 0 | 1 | 2; z: number; lanes?: number[] }[];
     money: { lane: 0 | 1 | 2; z: number; kind: 'trail' | 'bundle' | 'stack'; count?: number }[];
     buffSlots: { lane: 0 | 1 | 2; z: number }[];
   }
   ```
2. Loại vật cản và cách vượt (đặt trong config):
   - `motorbike`, `taxi`, `bus` (dài 3x), `cargoTricycle` → đổi làn
   - `pothole`, `lowBarrier`, `streetVendor` → nhảy
   - `hangingSign`, `boomGate`, `clothesline` (có thể phủ 1–3 làn, CHỈ residential) → chui

   Mỗi loại là khối màu khác nhau, hình dáng gợi đúng cách né (thấp / cao / treo).
3. `src/world/SegmentManager.ts`: luôn giữ 3 segment phía trước, nhận "playlist" từ bên ngoài (hàm `pickNext(context)`) để Phase/Endless quyết định sau. Tạm thời: random theo biome + không lặp 3 segment gần nhất. Object pooling cho vật cản.
4. Script `npm run validate:segments`: kiểm tra 10 m đầu/cuối trống, mọi hàng vật cản còn ít nhất 1 cách qua, khoảng cách hai hàng ≥ 0,6s ở tốc độ tối đa, clothesline không xuất hiện ở city.
5. Tạo 4 segment mẫu: `city-easy`, `city-medium`, `residential-easy`, `residential-medium`.
6. `src/systems/CollisionSystem.ts`: AABB player vs obstacle. Chạm là emit `player:crash` → state GameOver (tạm: dừng xe, rung camera, chữ THUA + nút Chơi lại). Hitbox vật cản thu nhỏ 10% so với mesh.
7. Near-miss: đi qua vật cản ở làn kề trong khoảng 0,2s mà không chạm → emit `score:nearMiss`.

## Không làm
Cướp, tiền (chỉ đọc schema, chưa spawn), buff.

## Tiêu chí nghiệm thu
- [ ] Chạy 3 phút liên tục không gặp đoạn nào không thể vượt.
- [ ] Script validate báo lỗi khi cố ý sửa một segment chặn cả 3 làn bằng xe buýt.
- [ ] Chạm bất kỳ vật cản nào đều thua; nhảy qua ổ gà và chui qua dây phơi thì an toàn.
- [ ] Chơi lại reset sạch (không sót vật cản cũ, không rò bộ nhớ).
- [ ] Thêm segment mới chỉ cần thêm file JSON.
