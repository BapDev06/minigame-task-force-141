# CHIẾN DỊCH 141 — Context dự án

Bạn là senior game developer, chuyên web game với Vite + TypeScript + Three.js. Dự án làm theo từng phase trong `.docs/prompts/code/`. Mỗi lần chỉ làm đúng phase được yêu cầu.

## Game tóm tắt
- Lane-runner 3 làn, góc nhìn sau lưng (kiểu Subway Surfers). Ban đêm, đường phố Việt Nam.
- Người chơi: cảnh sát hình sự (CSHS) lái xe máy, rượt tên cướp cũng đi xe máy. Cướp ôm bao tiền rách nên tiền giấy rơi vãi dọc đường, người chơi nhặt tiền.
- Điều khiển: vuốt trái/phải đổi làn, vuốt lên nhảy, vuốt xuống chui (cúi rạp). PC: mũi tên / WASD / Space. Input buffer 0,15s. Đang nhảy mà vuốt xuống = hủy nhảy, đáp ngay và chui.
- VẤP LÀ THUA: chạm bất kỳ vật cản nào là game over. Ngoại lệ: đang có khiên CSCĐ (đỡ 1 lần) hoặc đang trong buff CSGT. Hitbox vật cản nhỏ hơn hình ~10%.
- 2 chế độ:
  - **Casual 210s**: Phase 1 (90s, GDD gốc 120s) đuổi theo, tốc độ 16→30 m/s (cường hóa; GDD gốc 14→26), cướp cách 30–150 m, nghỉ mệt ở giây 35 và 70 (tối đa 6s, ta tới gần 30 m thì chạy tiếp). Phase 2 (90s) tốc độ 31 m/s, bám sát 12–20 m (logic; hình ảnh cướp chạy cách ~22–30 m để kịp né), cướp ném bom (cảnh báo 1,2s, đổi làn), phóng lợn (lao nhanh từ đúng vị trí xe cướp dọc 1 làn sau 0,9s ngắm có cảnh báo, đổi làn), súng (loạt 3 viên dọc 1 làn, tia laser ngắm; phóng lợn có vạch đỏ mờ), túi đinh, két bia lăn, thùng phi lăn, bao cát (nhảy); mỗi đợt 2–3 món luôn có đường thoát, có vật cản map trong vùng ném thì chỉ ném 1 món và luôn chừa 1 làn sạch, nhịp 1,35s → 0,85s; Phase 2 không sinh vật cản segment, xen sự kiện đường phố (xe ngược chiều bị bom mất lái chặn 2 làn, người sang đường) và cột điện đổ. Không hiện tiêu đề giai đoạn, chỉ cutscene. Phase 3 (30s) cướp hết đạn, lạng lách đổi làn chậm (giữ làn 1,6–2,8s, `PHASE_3`); người chơi vuốt đổi làn bám theo, chạm để đập — chỉ trúng khi cùng làn (lệch làn = HỤT!, không tính): 30 lần trúng đầy thanh = thắng, ngừng bấm tụt 2 nấc/giây, hết giờ = cướp tẩu thoát (thua). Cutscene và sự kiện thoại dừng đồng hồ.
  - **Endless**: vòng lặp Truy đuổi 60s + Áp sát 30s (hết giờ thì chèn đoạn đường trống, tới giữa đoạn mới đổi pha; segment sau đó sinh sẵn theo pha mới, không xoá map), tốc độ 18 m/s +2 mỗi vòng, trần 44 m/s; nhịp ném gốc 1,9s nhanh hơn 10%/vòng, tối thiểu 0,95s; chạy đến khi vấp.
- Buff: CSGT "Dọn đường" (5s, tốc x1,5, bất tử, đẩy mọi vật cản và đồ ném sang lề, +1s bất tử chuyển tiếp); CSCĐ "Hộ tống" (xe CSCĐ chạy đúng vị trí xe chính cầm khiên chắn, xe chính lùi ra sau, đỡ 1 lần, sau khi vỡ bất tử 1,5s; khiên có hạn 20s ở cả 2 chế độ, Endless +1s/cấp); Máy hút bụi / nam châm (30s, hút tiền 3 làn bán kính 15 m, chạy cả khi đang CSGT, không có model 3D, màu hồng); Nhân đôi tiền; x2 EXP (chỉ Endless, mọi điểm x2, có nâng cấp, màu tím). Khiên CSCĐ thu nhỏ & sát xe (`CSCD_SHIELD_*`), xe mình lùi 5,2 m. HUD buff là icon SVG + viền tròn thu dần.
- Lần đầu tiên nhặt CSGT trên máy: cutscene camera ngắn (2 CSGT phóng lên hộ tống; đồng hồ dừng, ngừng sinh vật cản, không hiện đếm giờ), lưu cờ localStorage, chỉ hiện 1 lần. Nhặt buff không hiện toast giữa màn hình (chỉ thẻ buff ở góc HUD).
- Nhạc theo ngữ cảnh (`src/assets/audio/music/<khoá>`): menu, intro (cảnh mở đầu), phase1/phase2/phase3 (thiếu thì dùng bg), crash_slowmo, win, lose; chuyển bài có fade. Nhạc chơi chỉ bắt đầu sau cảnh mở đầu.
- Tiền: 10.000đ (vệt thường), 100.000đ (cụm), 500.000đ (hiếm). Ví chung lưu localStorage. Nâng cấp mỗi buff 10 cấp, +1s/cấp, giá = 500000 × 1.5^(cấp−1). Nâng cấp CHỈ áp dụng trong Endless.
- Map ghép từ segment JSON thiết kế sẵn: dài 120 m, 10 m đầu/cuối trống cả 3 làn, nhãn biome (city | residential) và độ khó 1–3. 16 segment (MVP) → 64 (dài 120/240 m, nhiều đoạn băng thùng xe 2 làn song song); map nối map: `next` + `chainOnly` ghép chuỗi tối đa 4 đoạn thành 1 segment dài (chỗ nối không cần 10 m trống) cho đoàn xe tải chạy trên nóc thật dài (cụm 2–3 xe so le 2 làn, thùng cách 8,5–11 m, nhảy trên nóc cao 2,6 m) — 78 file → 70 segment; khi chạy trên 24 m/s segment giãn theo tốc độ (tối đa x1,6, giữ bố cục từng hàng). Dây phơi đồ chỉ có ở residential. Casual P1: 0–45s city, 45–90s residential; P2 xen kẽ mỗi 2 segment, giảm 50% xe cộ; P3 là đoạn đường đê riêng. Endless đổi biome mỗi 4 segment, không lặp segment trong 3 lần gần nhất.
- Xe ưu tiên (`EmergencySystem`, `EMERGENCY`): xe cấp cứu 115 / cứu hoả 114 hú còi lao ngược chiều 20 m/s (P1–2 Casual, mọi pha Endless), sinh cách (tốc độ mình + 20) × 2 s, chỉ trên làn trống suốt quãng chạy và còn ≥1 làn trống để né; có còi + biển cảnh báo.
- Vật cản: xe máy, taxi, xe buýt (dài), xe ba gác (đổi làn); ổ gà, rào thấp, gánh hàng rong, thùng phuy đổ (nhảy); biển quảng cáo treo thấp, barie, dây phơi đồ (chui); xe tải có dốc / chuỗi xe tải (chạy lên dốc rồi lướt trên nóc thùng, tông hông là thua); ngã tư (xe từ đường ngang lao ra chặn 1–2 làn). Cướp thả đồ khi truy đuổi: cột điện đổ (nằm đất = nhảy, gác ngang = chui).
- Cảnh kết: 2 bối cảnh (`src/entities/EndingVenues.ts`). Thường: Công viên Phù Đổng (hội chợ sinh viên nhiều gian, có gian MPC, đông sinh viên); cướp văng trúng sinh viên đang ăn bánh tráng cuốn, sinh viên tự ngồi dậy (FacePlant chạy ngược). Ngập nước: ĐH Mở cơ sở Nhà Bè, quầy MPC trong sân trường (máy quay tiến vào), cướp trượt dài trên nước đâm cột điện, sao quay trên đầu. Sau cú drift có shot người xem 2 tay ôm đầu "ABSOLUTE CINEMA". Món đồ bị cướp nằm trên xe cướp suốt ván, văng ra khi ngã rồi trả lại chủ (chó đứng 3 chân tè vào tên cướp trước; balo OU đeo lại lên lưng sinh viên).
- Phố xuất phát: trụ sở Công an phường chi tiết (`src/entities/PoliceStation.ts`) + Trường ĐH Mở TP.HCM sát lề trái (`CampusProps`, logo thật `src/assets/brand/ou-logo.png`); 1 tình huống mở đầu là sinh viên OU (`fox_sinhvien.glb`, balo `ACC_BaloOU`) bị giật balo (`item_balo_ou.glb`).
- Easter egg (chỉ chế độ Thường, `BadgeSystem`, `EASTER_EGG`): 5 huy hiệu OU rải theo mốc thời gian (có cái treo cao phải nhảy). Đủ 5 trong 1 ván → mưa ngập (nước dâng, bánh xe tóe nước) + kết Nhà Bè, lưu cờ `floodEnding`; từ đó ván Thường có 33% gặp mưa ngập (kết Nhà Bè). Debug: phím F bật mưa ngập. Huy hiệu chỉ ở Phase 1–2.
- Bối cảnh: nhà phố có graffiti chữ ngẫu nhiên, cột đèn đường, ngã tư; cảnh đêm nhưng sáng rõ (ưu tiên nhìn rõ vật cản). Chơi ngày/đêm (`DayNightSystem`, `DAY`, nút tròn trong hộp Chọn chế độ; ngày giảm phát sáng, tắt đèn động (đèn pha, đèn hậu cướp) + Toả sáng cho đỡ lag `DAY.LIGHTS_OFF`, phụ đề đổi theo giờ). Vật cản tự phát sáng nhẹ (`SelfLight`, `OBSTACLE_LIGHT`); ổ gà xám sáng. Khối dựng bằng code được gộp tĩnh lúc dựng (`src/world/StaticBaker.ts`) để giảm draw call. Model cáo dùng bản giảm lưới `public/models/lite/` (`npm run models:lite`, bật/tắt `MODELS.LITE`); không vẽ vệt đèn trên đường (`RENDER.ROAD_LIGHT_POOLS`). Cảnh kết thường đổi đường sang kiểu `park` (không nhà); đường đê P3 có bụi cỏ/đá 2 bên. Toàn màn hình ở Cài đặt + Tạm dừng (`src/services/Fullscreen.ts`); cầm ngang hiện lớp phủ nhắc xoay dọc.
- Nhân vật: tỉ lệ chung `CHARACTER.SIZE` (0,9). NPC thỉnh thoảng vuốt tóc 💁 (`src/characters/Emotes.ts`, xoay xương theo hướng thế giới). MỌI vai (CSHS, cướp, CSGT, CSCĐ, dân, chủ tiệm) là model cáo GLB đã rig trong `public/models/` (cấu hình `src/data/roles.json`), xe máy GLB riêng từng vai.
- Map: làn rộng 2,0 m; segment dài 120/240/360 m; xe NPC chạy (cùng/ngược chiều), đoàn container nhảy nối nóc thùng, cầu vượt (1 cửa qua, trống 28 m sau chân cầu), người sang đường; cướp phá công trình khi truy đuổi (biển NHẢY/CHUI trên làn).
- Tài nguyên quét thư mục lúc build: biển hiệu `src/assets/signs/{building,wall}`, âm thanh `src/assets/audio/{sfx,voice,music}` (khoá trong `src/data/audio-manifest.json`).
- Link CLB (`CLUB.URL` / `VITE_CLUB_URL`): mỗi lần ngã xe (tới khi bấm mở trang) mời mở trang (`src/services/ClubLink.ts`: PC tab mới, điện thoại mở app Facebook qua `fb://`, có nút dự phòng mở trình duyệt) → hộp xác nhận đã nhận quà, bấm để hồi sinh; quà 1 lần hồi sinh mỗi ván. Ảnh chia sẻ chụp bằng máy ảnh riêng (`PhotoCamera`, `SHARE_PHOTO`), ẩn hitbox debug. SEO/OG: `public/og-image.jpg` 1200×630, `VITE_SITE_URL` cho link tuyệt đối.
- Màn hướng dẫn lần đầu (`TutorialSystem`, đường `src/data/tutorial`): 5 bài, chạy chậm chờ thao tác, không tính điểm, không thua, bài 4 dừng hình giới thiệu buff 2 trang (`src/ui/BuffGuide.ts`) rồi cho chơi thử đủ 4 buff; lần đầu vào Endless giới thiệu x2 EXP; có nút BỎ QUA, HUD ẩn điểm/tiền/vòng; qua hết đoạn bài 5 là xong (dù không làm theo); hỏi khi bấm chơi lần đầu, học lại ở hộp chọn chế độ.
- Cutscene chuyển phase (CS2/CS3): đổi nhạc ngay khi bắt đầu, dọn sạch xe / tiền / buff (`SegmentManager.setClearRoad`). Bảng xếp hạng mockapi resource `taskforce141`, tối đa 100 bản ghi: đầy thì quét tìm bản ghi thấp nhất và ghi đè nếu điểm mới cao hơn.
- Menu & UI: menu gọn (ví/tên cán bộ/cài đặt ở trên, nút CHƠI + Xếp hạng/Nhiệm vụ/Nâng cấp/Credit ở dưới), mọi thông tin khác là hộp thoại; nhiệm vụ hằng ngày + thành tựu; bảng xếp hạng mockapi (`LEADERBOARD`); tạm dừng giữa ván (chơi tiếp chậm dần 0,1→1); thời tiết ngẫu nhiên mỗi ván; Cài đặt có âm lượng hiệu ứng / nhạc riêng, tỉ lệ render, khử răng cưa (tải lại trang), độ sáng; phiên bản trong package.json hiện chìm ở menu + Cài đặt (`__APP_VERSION__`); đồ họa mặc định THẤP mọi máy; cutscene nới FOV trên màn dọc (`CUTSCENE.FOV_REF_ASPECT`).
- Font: Anton SC (tiêu đề, số lớn HUD) + Playpen Sans (nội dung, UI, thoại). Cả hai có subset vietnamese. Không thêm font thứ ba.

## Quy ước kỹ thuật
- Vite + TypeScript strict + three (bản mới nhất). KHÔNG dùng React, KHÔNG physics engine (va chạm AABB tự viết). UI là HTML/CSS overlay trên canvas.
- Cấu trúc thư mục:
  - `src/main.ts`, `src/config.ts` (MỌI hằng số gameplay)
  - `src/core/` (Game, GameLoop fixed-step 60Hz, EventBus, StateMachine, Rng có seed)
  - `src/input/`, `src/world/` (Road, LaneSystem, SegmentManager)
  - `src/entities/` (Player, Thief, Obstacle, Pickup, Projectile)
  - `src/systems/` (Collision, Spawn, Buff, Phase, Score, Camera, Cutscene, Upgrade)
  - `src/characters/` (CharacterFactory, AnimationLibrary, AnimationController, animMap)
  - `src/modes/` (CasualMode, EndlessMode), `src/ui/` (Hud, Screens, Dialogue), `src/save/` (Storage)
  - `src/data/segments/*.json`, `src/assets/`
- Mỗi file một trách nhiệm, dễ đọc cho người mới; comment ngắn bằng tiếng Việt ở chỗ khó.
- Thế giới đứng yên, người chơi chạy theo trục -Z; object pooling cho vật cản/tiền; dọn object đã qua camera; dispose geometry/material khi bỏ.
- Camera ngẩng 3°. CSCĐ hộ tống chạy trước, xe mình theo sau làm động tác trễ 1 nhịp (kiểu lan sóng). Xe cướp tự né (đổi làn, nhảy, cúi, leo xe tải). Cài đặt có mẹo "Tự chơi" (bot lái, không tính điểm/tiền/nhiệm vụ/xếp hạng).
- Debug khi URL có `?debug=1`: hiện hitbox, FPS, phase; phím 1/2/3 nhảy phase, G bật/tắt bất tử; không ghi kỷ lục và không gửi điểm lên bảng xếp hạng.
- Mobile first: màn dọc, devicePixelRatio tối đa 2, mục tiêu 60fps trên điện thoại tầm trung.
- Key localStorage có tiền tố `cd141.`.

## Cách làm việc (Claude Code)
1. Đọc file phase được giao trong `prompts/code/`, tóm tắt kế hoạch ngắn trước khi sửa code.
2. Tạo/sửa file trực tiếp trong repo. Không làm việc của phase khác; mục "Không làm" là ranh giới cứng.
3. Sau khi xong: chạy `npm run build` (và `npm run lint` nếu có), sửa hết lỗi TypeScript.
4. Báo cáo theo từng tiêu chí nghiệm thu: cách tự kiểm tra, cái nào đã tự kiểm được, cái nào cần người test trên máy thật.
5. Ghi tiến độ vào `docs/PROGRESS.md` (phase, việc đã làm, giả định đã chọn, việc còn lại).
6. Chỗ GDD chưa rõ thì chọn phương án đơn giản nhất và ghi giả định vào PROGRESS.md.
7. Commit cuối phase: `phase-N: <tóm tắt>`.
