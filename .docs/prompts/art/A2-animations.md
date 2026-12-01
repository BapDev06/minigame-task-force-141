# A2 — Thư viện animation cho model cáo

Dùng cho animator, tool text-to-motion (Cascadeur, DeepMotion, Meshy, v.v.) hoặc tự key trong Blender. Prompt từng clip viết bằng tiếng Anh vì tool tạo motion hiểu tốt hơn.

## Quy ước chung (dán kèm mọi yêu cầu)
```
Character: an anthropomorphic cartoon fox (bipedal, rigged), used for ALL roles in a mobile runner game.
Style: cartoony and snappy, clear anticipation and overshoot, readable silhouettes.
IMPORTANT: the gameplay camera sits BEHIND and slightly ABOVE the rider, so every gameplay motion must read clearly from the back view.
Riding clips: the fox sits on a motorbike seat, hands on handlebars, feet on footpegs. Animate the rider only; the bike tilt/bounce is done in code.
Export: 30 fps, IN PLACE (no root translation), exact clip names below, loop clips start and end on the same pose.
Tail and ears: leave neutral, secondary motion is added procedurally in code.
```

## Danh sách clip
P0 = cần cho gameplay (Phase 8a). P1 = cutscene (Phase 9).

| Clip | Vai | Loop | Dài | Ưu tiên | Dùng khi |
| --- | --- | --- | --- | --- | --- |
| ride_idle | Mọi người lái | ✓ | 1,0s | P0 | Chạy bình thường |
| ride_lean_left / ride_lean_right | Mọi người lái | | 0,3s | P0 | Đổi làn |
| ride_jump_start / ride_jump_air / ride_jump_land | Mọi người lái | air ✓ | 0,2 / 0,4 / 0,25s | P0 | Nhảy (bốc đầu) |
| ride_duck_enter / ride_duck_loop / ride_duck_exit | Mọi người lái | loop ✓ | 0,15 / 0,6 / 0,15s | P0 | Chui |
| ride_boost | CSHS | ✓ | 0,8s | P0 | Buff Dọn đường |
| ride_hit_react | CSHS, cướp | | 0,4s | P0 | Khiên vỡ / bị húc nhẹ |
| ride_crash | CSHS | | 1,2s | P0 | Vấp — thua |
| ride_ram | CSHS | ✓ | 0,5s | P0 | Phase 3 húc |
| ride_look_back | Cướp | | 0,8s | P0 | Ngoái lại kiểm tra |
| throw_back | Cướp | | 0,6s | P0 | Ném bom / đinh / két bia |
| shoot_back | Cướp | | 0,8s | P0 | Bắn súng ra sau |
| rest_pant | Cướp | ✓ | 1,5s | P0 | Nghỉ mệt giây 45/90 |
| rest_startle | Cướp | | 0,6s | P0 | Giật mình chạy tiếp |
| wobble_hit | Cướp | ✓ | 0,5s | P0 | Phase 3 bị húc loạng choạng |
| direct_traffic | CSGT | ✓ | 1,2s | P0 | Đứng dọc đường khi Dọn đường |
| whistle_push | CSGT | | 0,8s | P0 | Thổi còi, đẩy xe sang lề |
| stand_idle | CSGT, CSCĐ, chủ tiệm | ✓ | 2,0s | P0 | Đứng chờ |
| shield_block | CSCĐ | | 0,6s | P0 | Khiên đỡ vật cản |
| talk | Mọi vai | ✓ | 1,5s | P1 | Hộp thoại EV-CSGT |
| sit_drink_tea | CSHS | ✓ | 2,0s | P1 | CS0 ngồi quán cóc |
| stand_up_alert | CSHS | | 0,8s | P1 | CS0 phát hiện cướp |
| rip_jacket | CSHS | | 1,5s | P1 | CS0 lột áo (khoảnh khắc chính) |
| mount_bike | CSHS | | 1,0s | P1 | CS0 nhảy lên xe |
| show_badge | CSHS | | 1,2s | P1 | EV-CSGT giơ thẻ ngành |
| snatch_bag | Cướp | | 1,0s | P1 | CS0 giật bao tiền |
| taunt | Cướp | | 1,2s | P1 | CS2 cười khẩy |
| dig_empty_trunk | Cướp | | 1,5s | P1 | CS3 mò cốp trống |
| fall_off | Cướp | | 1,2s | P1 | CS4 ngã vào bãi cỏ |
| surrender | Cướp | ✓ | 1,0s | P1 | CS4 giơ tay |
| escape_wave | Cướp | | 1,0s | P1 | CS5b vẫy chọc tức |
| stop_signal | CSGT | | 0,8s | P1 | EV-CSGT giơ gậy chặn xe |
| salute | CSGT | | 1,0s | P1 | EV-CSGT chào |
| run_in | CSCĐ | ✓ | 0,8s | P1 | CS4 chạy tới |
| cuff | CSCĐ | | 1,5s | P1 | CS4 còng tay |
| shocked | Chủ tiệm | | 1,0s | P1 | CS0 bị giật bao tiền |
| thank_bow | Chủ tiệm | | 1,5s | P1 | CS4 nhận lại tiền |
| win_pose | CSHS | | 2,0s | P1 | Bảng kết quả thắng |

Tùy chọn (blend shape mặt): `blink`, `mouth_talk`, `angry`, `happy`, `shock`.

## Prompt từng clip

### Lái xe (dùng chung)
- **ride_idle** — Fox seated on a motorbike, both hands on the handlebars, feet on footpegs. Gentle up-and-down bounce from the road, shoulders relaxed, head steady looking forward with a tiny scan left and right. Seamless loop, in place.
- **ride_lean_left** — From ride_idle, quickly lean the upper body and hips to the left as if steering into a lane change, head stays level, then return to neutral. Snappy, 0.3 s. Mirror for **ride_lean_right**.
- **ride_jump_start** — Rider pulls up on the handlebars and shifts weight back to pop a wheelie, knees bend then push. 0.2 s.
- **ride_jump_air** — Rider in the air, body slightly stretched, elbows out, tail up for balance feeling. Seamless loop.
- **ride_jump_land** — Rider absorbs the landing: knees and elbows compress, head dips, then settles back to ride_idle pose. 0.25 s.
- **ride_duck_enter / ride_duck_loop / ride_duck_exit** — Rider flattens the chest onto the fuel tank, head tucked low below shoulder line, elbows tight (enter 0.15 s); hold low with tiny bounce (loop 0.6 s); push back up to ride_idle (exit 0.15 s).
- **ride_boost** — Speed-tuck pose: chest low, chin forward, elbows tucked, determined. Small rapid vibration. Seamless loop.
- **ride_hit_react** — Quick jolt: upper body snaps back then recovers, one hand briefly loosens on the handlebar. 0.4 s.
- **ride_crash** — Bike stops abruptly: fox is thrown forward over the handlebars, tumbles, lands sitting dazed with a small head shake. Exaggerated cartoon, no gore. 1.2 s.
- **ride_ram** — Rider stands slightly on the footpegs and lunges forward repeatedly as if pushing the bike into the target ahead, determined face. Loop 0.5 s.

### Cướp
- **ride_look_back** — Rider twists the torso and looks back over the right shoulder, one hand stays on the handlebar, then returns forward. 0.8 s.
- **throw_back** — Rider reaches into the bag on the back with the right hand and tosses an object backward overhand, then back to the handlebar. Readable from behind. 0.6 s.
- **shoot_back** — Rider turns the torso, extends the right arm backward holding a toy-like pistol, small recoil, returns. Cartoon, no blood. 0.8 s.
- **rest_pant** — Bike stopped, one foot down on the ground, rider hunched over the handlebars, shoulders heaving, heavy panting. Seamless loop.
- **rest_startle** — From rest_pant: jolts upright in surprise, glances back, then hunches forward and twists the throttle to flee. 0.6 s.
- **wobble_hit** — Rider wobbles side to side losing balance, arms flailing slightly, struggling to hold the handlebars. Seamless loop.
- **snatch_bag** — Rider leans sideways from the moving bike and grabs a bag with the right hand, pulls it to the chest. 1.0 s.
- **taunt** — Rider looks back and laughs mockingly, shoulders shaking, points backward. 1.2 s.
- **dig_empty_trunk** — Rider reaches back, rummages in an empty bag, flips it upside down, nothing falls out, panicked face. 1.5 s.
- **fall_off** — Thrown sideways off the bike, rolls into grass, ends lying on the back. Cartoon. 1.2 s.
- **surrender** — Kneeling, both hands raised, ears flat, nervous small shakes. Seamless loop.
- **escape_wave** — Looks back while riding away and waves mockingly with one hand. 1.0 s.

### CSGT
- **direct_traffic** — Standing traffic officer waving a baton in big clear arcs to the side, signalling vehicles to move aside. Seamless loop.
- **whistle_push** — Brings a whistle to the mouth, blows hard (cheeks puff), and pushes both palms outward to the side. 0.8 s.
- **stop_signal** — Steps forward and raises the baton high with the other palm out to stop a vehicle. 0.8 s.
- **salute** — Sharp, friendly salute, then points down the road. 1.0 s.

### CSCĐ
- **shield_block** — Riding alongside, raises a riot shield to block an impact, shield shakes, rider is knocked back and drops out of formation. 0.6 s.
- **run_in** — Determined jog forward holding the shield. Seamless loop, in place.
- **cuff** — Bends down and cuffs the hands of a kneeling suspect, then stands up proudly. 1.5 s.

### CSHS (cutscene)
- **sit_drink_tea** — Sitting on a low plastic stool, sipping iced tea from a glass, casual and relaxed. Seamless loop.
- **stand_up_alert** — Ears perk up, puts the glass down, stands up sharply, eyes locked ahead. 0.8 s.
- **rip_jacket** — Signature hero move: grabs the jacket collar with both hands and rips it off in one dramatic motion, flinging it back, revealing the uniform, ends in a confident pose. Strong anticipation. 1.5 s.
- **mount_bike** — Runs two steps and jumps onto the motorbike seat, grabs the handlebars. 1.0 s.
- **show_badge** — While seated on the bike, pulls an ID badge from the chest pocket and holds it up toward someone on the side. 1.2 s.
- **win_pose** — Standing next to the bike, fist pump then a confident thumbs-up to the camera. 2.0 s.

### Dùng chung / chủ tiệm
- **talk** — Standing or seated, natural talking gestures with one hand, head nods. Seamless loop.
- **stand_idle** — Relaxed standing, weight shift, occasional ear twitch. Seamless loop.
- **shocked** — Jumps back in surprise, hands up, mouth open. 1.0 s.
- **thank_bow** — Receives a bag with both hands, hugs it, bows gratefully. 1.5 s.

## Sau khi có clip
1. Gom tất cả vào `fox_anims.glb` (cùng skeleton với `fox_base.glb`), tên clip đúng bảng trên.
2. Clip lái xe: kiểm tra trong Blender với model xe đặt ở socket `seat`, sửa tay/chân bám đúng `handlebar_*` / `footpeg_*` (dùng IK nếu tool sinh motion bị lệch).
3. Xóa key root translation; kiểm tra loop không giật.
