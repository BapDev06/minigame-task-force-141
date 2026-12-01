# A1 — Biến thể vai trên model cáo (dùng khi chỉnh model trong Blender / tool 3D)

Tôi có một model **cáo nhân hóa đã rig** (.glb). Trong game "CHIẾN DỊCH 141", cùng con cáo này đóng mọi vai. Hãy hướng dẫn / thực hiện chuẩn bị model theo spec sau. **Không đổi bộ xương gốc** — mọi vai dùng chung một thư viện animation.

## 1. Cấu trúc file đầu ra
- `fox_base.glb` — mesh thân cáo + skeleton gốc + toàn bộ mesh trang phục (skinned vào cùng skeleton, mặc định ẩn) + socket bone.
- `fox_anims.glb` — chỉ chứa animation clip (cùng skeleton), xem A2.
- `fox_props.glb` — phụ kiện rời gắn vào socket: mũ, gậy, còi, khiên, bao tiền, thẻ ngành, còng, kính lão.
- `bikes.glb` — 3 xe máy (xem mục 4).

## 2. Socket bone (bone rỗng, con của bone tương ứng, đặt tên chính xác)
`socket_head`, `socket_hand_R`, `socket_hand_L`, `socket_back`, `socket_hip`, `socket_face` (khăn bịt mặt / kính).

## 3. Biến thể từng vai
| Vai | Màu lông (material `fur`) | Mesh trang phục bật | Props theo socket |
| --- | --- | --- | --- |
| CSHS | Cam gốc | `outfit_police_shirt` (áo cảnh sát xanh ô liu + phù hiệu "141" cách điệu) + `outfit_cshs_jacket` (áo khoác jean, lớp ngoài, TÁCH RIÊNG để cảnh lột áo) | head: mũ lưỡi trai (intro) / mũ bảo hiểm (gameplay); hand_R: thẻ ngành (chỉ cutscene) |
| Cướp | Xám tro (#6B6B73) | `outfit_black_jacket` | head: mũ fullface đen; face: khăn bịt mặt; back: bao tiền rách |
| CSGT | Cam gốc | `outfit_reflective_vest` (áo vàng phản quang #F5D90A, viền bạc) | head: mũ CSGT; hand_R: gậy chỉ huy phát sáng (emissive); socket_face: còi |
| CSCĐ | Cam sẫm (#B85A1E) | `outfit_camo` (rằn ri xanh #4F6B3A) | head: mũ bảo hiểm có kính; hand_L: khiên chống bạo động; hip: còng |
| Chủ tiệm | Trắng kem (#EFE6D6) | `outfit_apron` (tạp dề) | face: kính lão; hand_R: bao tiền (cutscene) |

Không sao chép quân hiệu/huy hiệu thật — phù hiệu là bản cách điệu số "141".

## 4. Xe máy (`bikes.glb`)
- `bike_scooter_manual` (xe số — CSHS), `bike_clutch_red` (tay côn đỏ — cướp), `bike_cscd` (mô tô — CSCĐ).
- Mỗi xe có empty: `seat`, `footpeg_L`, `footpeg_R`, `handlebar_L`, `handlebar_R`; node bánh `wheel_F`, `wheel_R` (quay quanh trục X bằng code); đèn pha / đèn hậu là mesh emissive riêng.

## 5. Ngân sách hiệu năng (mobile)
- Cáo người chơi ≤ 15k tris, cáo NPC ≤ 8k tris, bản LOD cho hàng CSGT ≤ 3k tris. Xe ≤ 6k tris.
- Tối đa 1 texture atlas 1024² cho thân + 1 atlas cho trang phục; đổi màu lông bằng màu material, không cần texture riêng cho từng vai.
- Xuất glb nén Meshopt hoặc Draco, Y-up, đơn vị mét, scale cáo cao ~1,1 m khi đứng.

## 6. Kiểm tra
- Mở `fox_base.glb` trong https://gltf-viewer.donmccurdy.com/: bật từng mesh trang phục, đảm bảo không xuyên lưới khi chạy thử clip `ride_idle` và `rip_jacket`.
- Ghi lại danh sách tên mesh / socket thực tế vào `src/data/roles.json` (xem Phase 8a).
