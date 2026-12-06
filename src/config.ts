/**
 * Toàn bộ hằng số cấu hình cho Chiến Dịch 141.
 * Các phase sau sẽ bổ sung thêm tham số cân bằng vào file này.
 */

export const LOOP = {
  /** Bước cập nhật vật lý/logic cố định: 120Hz */
  FIXED_STEP: 1 / 120,
  /** Giới hạn delta mỗi frame (giây) để tránh nhảy vị trí khi chuyển tab */
  MAX_FRAME_DELTA: 0.1,
  /** Số bước update tối đa trong 1 frame để tránh vòng xoáy lag */
  MAX_SUBSTEPS: 5,
} as const;

export const ROAD = {
  /** Làn hẹp hơn (2,2 → 2,0m) để tăng phản xạ */
  LANE_WIDTH: 2.0,
  LANE_COUNT: 3,
  /** Chiều rộng mặt đường nhựa = 3 làn = 6.6m */
  get WIDTH(): number {
    return this.LANE_WIDTH * this.LANE_COUNT;
  },
  SIDEWALK_WIDTH: 2.8,
  SIDEWALK_HEIGHT: 0.18,
  CURB_WIDTH: 0.18,
  /** Chiều dài mỗi tile đường tái sử dụng (mét) */
  TILE_LENGTH: 20,
  /** Số lượng tile tái sử dụng: 10 tile = 200m phủ kín tầm nhìn + vùng sau camera */
  TILE_COUNT: 12,
  /** Đường đê / công viên: số bụi cỏ + đá mỗi bên mỗi tile */
  DYKE_PROPS_PER_SIDE: 4,
  /** Khoảng cách sau lưng người chơi trước khi tái chế tile lên phía trước */
  RECYCLE_BEHIND_PLAYER: 24,
  /** Kích thước vạch kẻ làn nét đứt */
  DASH_LENGTH: 2.4,
  DASH_WIDTH: 0.12,
  DASH_GAP: 2.6,
} as const;

export const SPEED = {
  /** Tốc độ khởi điểm Casual Phase 1 (m/s) */
  BASE_SPEED: 16,
} as const;

export const PHASE_1 = {
  /** Tổng thời lượng Phase 1 (giây): 1 phút */
  DURATION: 60,
  /** Tốc độ tăng theo bậc mỗi 15s: 16 -> 30 m/s */
  /** Cường hóa: nhanh hơn GDD gốc (14→26) */
  START_SPEED: 16,
  END_SPEED: 30,
  SPEED_STEP_INTERVAL: 15,
  /** Khoảng cách logic với tên cướp (mét) */
  GAP_INITIAL: 150,
  GAP_MIN: 30,
  GAP_MAX: 150,
  /** Tốc độ thu hẹp gap tự nhiên trong lúc truy đuổi bình thường (m/s) */
  GAP_NATURAL_CLOSE_RATE: 0.55,
  /** Mốc thời gian cướp dừng nghỉ mệt (giây) và thời gian nghỉ tối đa */
  REST_TIMES: [22, 46] as readonly number[],
  REST_MAX_DURATION: 6,
  /** Sau khi nghỉ mệt, cướp rồ ga giãn nhẹ trong thời gian ngắn để không bị dính chặt 30m */
  POST_REST_BOOST_DURATION: 2.2,
  POST_REST_BOOST_RATE: 14,
  /** Mốc chuyển khu vực Thành thị -> Khu dân cư (giây) */
  BIOME_SWITCH_TIME: 30,
  /** Chiều dài segment cổng chào chuyển khu vực (mét) */
  TRANSITION_GATE_LENGTH: 40,
} as const;

export const PHASE_2 = {
  /** Thời lượng Phase 2 — Áp sát (giây) */
  DURATION: 90,
  /** Tốc độ cố định Phase 2 (m/s) */
  SPEED: 31,
  /** Khoảng cách bám sát cướp (mét) */
  GAP_MIN: 12,
  GAP_MAX: 20,
  /** Giảm 50% xe cộ để nhường chỗ cho đồ cướp ném */
  VEHICLE_KEEP_RATIO: 0.5,
  /** Nhịp ném đồ: 0–30s mỗi 4s, 30–60s mỗi 2.5s */
  /** Cường hóa: ném dồn dập hơn (GDD gốc 4s → 2,5s) */
  THROW_INTERVAL_EARLY: 1.35,
  THROW_INTERVAL_LATE: 0.85,
  /** 10s cuối có những đợt ném 2 món liên tiếp */
  DOUBLE_THROW_LAST_SEC: 25,
  /**
   * Phase 2 chỉ còn đồ do cướp ném (không sinh vật cản segment): mỗi đợt 2–3 món, mỗi món 1 làn.
   * Đợt 2 món chừa 1 làn trống; đợt 3 món phủ cả 3 làn nhưng luôn có ≥ 1 món nhảy qua được (túi đinh / két bia).
   */
  VOLLEY_TRIPLE_CHANCE: 0.55,
  /** 25s cuối: tỉ lệ đợt 3 món */
  VOLLEY_TRIPLE_CHANCE_LATE: 0.8,
  /** Các món trong 1 đợt rời tay lệch nhau (giây) */
  VOLLEY_STAGGER_SEC: 0.08,
  /** Cột điện đổ ở Phase 2: tạm ngưng ném trong khoảng này để không chồng lên đợt ném (giây) */
  SABOTAGE_HOLD_SEC: 2.2,
  /**
   * Xe ngược chiều mất lái: cướp ném bom trúng 1 xe đang lao tới, xe xoay ngang chặn 2 làn, chừa 1 làn.
   * Lần đầu sau WRECK_FIRST_SEC, rồi cách nhau ngẫu nhiên MIN–MAX giây.
   */
  WRECK_FIRST_SEC: 4,
  WRECK_INTERVAL_MIN: 4,
  WRECK_INTERVAL_MAX: 6.5,
  /** Sinh xe cách người chơi (giây chạy) */
  WRECK_LEAD_SEC: 2.8,
  /** Xe chạy ngược chiều tới (m/s) trước khi trúng bom */
  WRECK_ONCOMING_SPEED: 9,
  WRECK_DRIVE_SEC: 0.6,
  /** Thời gian xoay ngang trượt tới chỗ dừng */
  WRECK_SPIN_SEC: 0.7,
  /** Sau khi xe mất lái: tạm ngưng ném để không chồng lên nhau (giây) */
  WRECK_HOLD_SEC: 2.2,
  /** Sự kiện đường phố: tỉ lệ là người sang đường (còn lại là xe ngược chiều mất lái) */
  STREET_CROSSER_CHANCE: 0.4,
  /** Người sang đường đi thành cặp nối đuôi (2 người cùng làn, cách CROSSER_PAIR_GAP m) */
  CROSSER_PAIR_CHANCE: 0.5,
  CROSSER_PAIR_GAP: 1.3,
  /** Thùng phi cướp hất xuống lăn về phía người chơi (m/s) */
  BARREL_ROLL_SPEED: 6,
  DOUBLE_THROW_DELAY: 0.45,
  /** Thời gian cảnh báo trước khi bom nổ / súng bắn (giây) */
  BOMB_WARN_SEC: 1.2,
  BOMB_ACTIVE_SEC: 0.28,
  /** Bom ném vòng cầu từ xe cướp, rơi xuống trước mặt người chơi; nổ khi người chơi chạy tới */
  BOMB_HIT_HALF_LENGTH: 2.4,
  /** Súng phóng lựu: đạn bay chậm từ đúng vị trí xe cướp về phía người chơi (tốc độ tương đối m/s) */
  /** Phóng lợn lao rất nhanh; bù lại cướp ngắm lâu hơn (biển cảnh báo nháy 3 lần trước) */
  ROCKET_REL_SPEED: 42,
  /** Súng: loạt 3 viên bay thẳng dọc 1 làn, có tia laser ngắm báo trước */
  GUN_REL_SPEED: 70,
  GUN_WINDUP_SEC: 0.8,
  GUN_Y: 1.15,
  /** Khoảng cách giữa các viên trong loạt (m) */
  GUN_SPACING: 2.2,
  ROCKET_WINDUP_SEC: 0.9,
  ROCKET_Y: 1.0,
  ROCKET_HALF_WIDTH: 0.45,
  ROCKET_HALF_HEIGHT: 0.32,
  ROCKET_HALF_LENGTH: 0.6,
  /** Két bia / túi đinh rơi từ xe cướp: két lăn chậm ngược về phía người chơi */
  CRATE_REL_ROLL: 3,
  /** Cướp chạy cách xa hơn trong Áp sát để kịp né (hình ảnh, không đổi gap logic 12–20m) */
  THIEF_VISUAL_MIN: 30,
  THIEF_VISUAL_MAX: 37,
  /** Thông số túi đinh & két bia lăn */
  NAILS_HEIGHT: 0.34,
  NAILS_LENGTH: 1.4,
  CRATE_HEIGHT: 0.72,
  CRATE_LENGTH: 1.15,
  CRATE_ROLL_SPEED: 12,
} as const;

export const PHASE_3 = {
  /** Thời lượng Phase 3 — Hạ gục (giây) */
  DURATION: 30,
  /** Tốc độ chạy song song trên đường đê (m/s) */
  SPEED: 22,
  /** 30 lần bấm đầy thanh = thắng */
  TARGET_TAPS: 30,
  /** Ngừng bấm > IDLE_GRACE_SEC thì thanh tụt DECAY_PER_SEC nấc/giây */
  DECAY_PER_SEC: 2,
  IDLE_GRACE_SEC: 0.38,
  /** Cướp giữ 1 làn ngẫu nhiên MIN..MAX giây rồi lạng sang làn kề (càng đầy thanh càng lạng nhanh) */
  THIEF_HOLD_MIN: 1.6,
  THIEF_HOLD_MAX: 2.8,
  /** Tốc độ lạng làn của cướp (hệ số lerp, nhỏ hơn THIEF.LANE_CHANGE_SPEED cho người chơi kịp theo) */
  THIEF_LANE_SPEED: 4,
  /** Cướp chạy trước mũi xe mình (m), lerp theo % thanh: đầu → cuối */
  THIEF_DIST_START: 2.8,
  THIEF_DIST_END: 2.0,
  /** Chỉ đập trúng khi cùng làn và cướp lệch tâm làn không quá (m) */
  HIT_TOLERANCE_X: 0.7,
} as const;

export const THIEF = {
  WIDTH: 0.9,
  HEIGHT: 1.6,
  LENGTH: 2.05,
  /** Ánh xạ gap logic (30..150m) sang khoảng cách hiển thị trực quan phía trước xe (mét) */
  VISUAL_DIST_MIN: 13,
  VISUAL_DIST_MAX: 62,
  LANE_CHANGE_SPEED: 7.5,
  AI_MIN_HOLD_TIME: 1.8,
  AI_MAX_HOLD_TIME: 3.4,
} as const;

export const MONEY = {
  VALUES: {
    trail: 10_000,
    bundle: 100_000,
    stack: 500_000,
  },
  COLORS: {
    trail: 0xc69a5b,
    bundle: 0x3fae6a,
    stack: 0x3aa7c9,
  },
  /** Khoảng cách giữa các tờ tiền trong 1 vệt (trail) */
  TRAIL_SPACING: 2.6,
  /** Kích thước hitbox nhặt tiền (rộng hơn vật cản để dễ ăn) */
  HITBOX_HALF_WIDTH: 0.72,
  HITBOX_HALF_HEIGHT: 0.55,
  HITBOX_HALF_LENGTH: 0.72,
  /** Độ cao đặt tiền theo ngữ cảnh */
  GROUND_Y: 0.65,
  JUMP_Y: 1.55,
  SLIDE_Y: 0.42,
  /** Tốc độ xoay & biên độ lắc lư */
  SPIN_SPEED: 3.2,
  BOB_SPEED: 4.5,
  BOB_AMPLITUDE: 0.14,
} as const;

export const SCORE = {
  PER_METER: 1,
  NEAR_MISS: 25,
  DODGE_PROJECTILE: 50,
  PHASE1_GAP_MULTIPLIER: 10,
  WIN_BASE_BONUS: 1000,
  WIN_PER_SEC_BONUS: 100,
  WIN_MONEY_BONUS: 1_000_000,
  NO_SHIELD_MULTIPLIER: 1.2,
  STAR_2_MIN_REMAINING_SEC: 10,
} as const;

/**
 * Đợt reset bảng xếp hạng: máy còn dữ liệu cũ sẽ bị xoá sạch localStorage đúng 1 lần kể từ mốc CUTOFF_MS.
 * Muốn reset đợt sau: đổi ID và CUTOFF_MS.
 */
export const DATA_RESET = {
  ID: '2026-12-05',
  CUTOFF_MS: Date.parse('2026-12-05T08:15:00+07:00'),
  /** Cờ đánh dấu máy đã reset đợt này */
  FLAG_KEY: 'cd141.dataReset',
} as const;

export const STORAGE_KEYS = {
  /** Object save gộp có version (Phase 7). Các key lẻ bên dưới chỉ dùng để migrate */
  SAVE: 'cd141.save',
  SAVE_VERSION: 3,
  WALLET: 'cd141.wallet',
  PLAY_COUNT: 'cd141.playCount',
  CSGT_INTRO_SEEN: 'cd141.csgtIntroSeen',
} as const;

export type BuffType = 'csgt' | 'cscd' | 'vacuum' | 'double' | 'exp';

export const BUFF = {
  /** CSGT — Dọn đường */
  CSGT_BASE_DURATION: 5,
  CSGT_GRACE_DURATION: 1,
  CSGT_SPEED_MULTIPLIER: 1.5,
  /** Tổng quãng đường rút ngắn gap trong suốt 5s Dọn đường (~40m) */
  CSGT_GAP_REDUCE_TOTAL: 40,
  /** Khoảng cách phía trước bắt đầu đẩy vật cản dạt sang lề (mét) */
  CSGT_PUSH_RANGE: 38,
  CSGT_PUSH_OFFSET_X: 7.4,
  CSGT_PUSH_LERP: 10,
  CSGT_MAX_PER_PHASE: 2,

  /** CSCĐ — Hộ tống (Khiên đỡ 1 lần) */
  CSCD_POST_INVINCIBLE: 1.5,
  /** Khiên có thời hạn ở cả Casual và Endless (Endless +1s/cấp) */
  CSCD_BASE_DURATION: 20,
  /**
   * Khi có khiên: xe CSCĐ chiếm đúng vị trí xe chính (cầm khiên đỡ đòn),
   * xe chính lùi lại phía sau bấy nhiêu mét (chỉ là hình ảnh, hitbox giữ nguyên).
   */
  CSCD_PLAYER_BACK_Z: 3.2,
  /** Khiên CSCĐ: thu nhỏ & kéo sát vào xe CSCĐ (m, + = về phía sau) cho đỡ che tầm nhìn */
  CSCD_SHIELD_SCALE: 0.7,
  CSCD_SHIELD_PULL_Z: 0.45,
  /** Xe mình làm theo động tác của xe CSCĐ phía trước trễ bấy nhiêu giây (kiểu làn sóng) */
  CSCD_FOLLOW_LAG: 0.24,
  /** 2 xe CSGT hộ tống: lệch ngang, nhỉnh lên trước, thời gian phóng tới */
  CSGT_ESCORT_SIDE_X: 1.55,
  CSGT_ESCORT_LEAD_Z: 2.4,
  CSGT_ESCORT_ARRIVE_SEC: 0.8,
  CSCD_DUPLICATE_BONUS: 100_000,

  /** Máy hút bụi */
  VACUUM_BASE_DURATION: 15,
  VACUUM_RADIUS: 15,
  VACUUM_PULL_SPEED: 34,

  /** Nhân đôi tiền: mọi tờ tiền nhặt được x2 (cọc tiền trên đường tách đôi có hoạt ảnh) */
  DOUBLE_BASE_DURATION: 15,
  DOUBLE_MULTIPLIER: 2,

  /** x2 EXP (chỉ Endless): mọi điểm kiếm được (quãng đường, né, lướt nóc) x2 */
  EXP_BASE_DURATION: 15,
  EXP_MULTIPLIER: 2,

  /** Chu kỳ pity (giây) để tần suất xuất hiện ổn định & luôn gặp đủ 3 buff trong 120s */
  PITY: {
    CSGT_FIRST_SEC: 22,
    CSGT_INTERVAL_SEC: 48,
    CSCD_FIRST_SEC: 10,
    CSCD_INTERVAL_SEC: 34,
    VACUUM_FIRST_SEC: 16,
    VACUUM_INTERVAL_SEC: 56,
    DOUBLE_FIRST_SEC: 30,
    DOUBLE_INTERVAL_SEC: 50,
    EXP_FIRST_SEC: 40,
    EXP_INTERVAL_SEC: 55,
  },

  /** Hitbox nhặt buff trên đường */
  HITBOX_HALF_WIDTH: 0.82,
  HITBOX_HALF_HEIGHT: 0.75,
  HITBOX_HALF_LENGTH: 0.82,
  PICKUP_Y: 0.95,

  /** Key localStorage đánh dấu đã xem sự kiện thoại EV-CSGT */
  STORAGE_KEY_CSGT_INTRO: 'cd141.csgtIntroSeen',
} as const;

/** Model 3D */
export const MODELS = {
  /** Dùng bản cáo đã giảm lưới trong public/models/lite (nhẹ ~4 lần, đỡ lag điện thoại) */
  LITE: true,
} as const;

/** Nhân vật (cáo + xe máy GLB) */
export const CHARACTER = {
  /** Tỉ lệ gốc model đã rig */
  BASE_SCALE: 1.3,
  /** Hệ số to/nhỏ chung mọi nhân vật (1 = gốc, 0.9 = nhỏ hơn 10%) */
  SIZE: 0.9,
} as const;

export const INPUT = {
  /** Khoảng dịch chuyển tối thiểu (px) để nhận vuốt ngay */
  SWIPE_MIN_DISTANCE: 30,
  /** Khoảng dịch chuyển tối thiểu (px) khi vuốt nhanh (flick) */
  SWIPE_FLICK_MIN_DISTANCE: 14,
  /** Vận tốc tối thiểu (px/ms) để nhận vuốt nhanh */
  SWIPE_VELOCITY_THRESHOLD: 0.45,
  /** Giới hạn thời gian & dịch chuyển để tính là TAP */
  TAP_MAX_DURATION_MS: 250,
  TAP_MAX_DISTANCE: 15,
  /** Thời gian nhớ đệm lệnh điều khiển (giây) */
  BUFFER_TTL: 0.15,
} as const;

export const PLAYER = {
  /** Kích thước khối hộp đại diện người chơi (Phase 1–7) */
  WIDTH: 0.85,
  HEIGHT: 1.55,
  LENGTH: 1.95,
  /** Làn xuất phát: 0 = trái, 1 = giữa, 2 = phải */
  START_LANE: 1,
  /** Thời gian đổi làn (giây) */
  LANE_CHANGE_DURATION: 0.15,
  /** Thời gian nhảy trên không (giây) & độ cao đỉnh parabol (mét) */
  JUMP_DURATION: 0.7,
  JUMP_HEIGHT: 1.6,
  /** Tốc độ rơi nhanh khi hủy nhảy bằng lệnh chui (m/s) */
  FAST_FALL_SPEED: 26,
  /** Thời gian chui (giây) & tỉ lệ chiều cao hitbox khi chui (50%) */
  SLIDE_DURATION: 0.7,
  SLIDE_HEIGHT_RATIO: 0.5,
  /** Hiệu ứng lắc nhẹ khi đang ở làn ngoài cùng mà vuốt ra ngoài */
  EDGE_SHAKE_DURATION: 0.16,
  EDGE_SHAKE_AMPLITUDE: 0.2,
  /** Góc nghiêng thân xe khi đổi làn (rad) */
  LEAN_ANGLE: 0.24,
  /** Trọng lực & vận tốc nhảy suy ra từ độ cao/thời gian: g = 8h/T², v0 = 4h/T */
  get GRAVITY(): number {
    return (8 * this.JUMP_HEIGHT) / (this.JUMP_DURATION * this.JUMP_DURATION);
  },
  get JUMP_VELOCITY(): number {
    return (4 * this.JUMP_HEIGHT) / this.JUMP_DURATION;
  },
  /** Nhảy từ nóc xe tải cao & xa hơn (bay ~0,9s) để vượt khoảng trống 8,5–11 m giữa 2 thùng hoặc sang nóc làn bên */
  ROOF_JUMP_HEIGHT: 2.6,
  /**
   * Nhảy từ nóc thùng bay tối đa bấy nhiêu mét (chạy nhanh thì thời gian bay ngắn lại, nhảy thấp hơn)
   * → mỗi cú nhảy đáp đúng thùng kế (khoảng trống 8,5–11 m + bấm sớm ≤4,5 m), không bay vượt 2 thùng.
   */
  ROOF_JUMP_MAX_DIST: 15.5,
  /** Thời gian bay tối thiểu của cú nhảy trên nóc (giây) để vẫn thấy rõ động tác */
  ROOF_JUMP_MIN_AIR: 0.38,
  get ROOF_JUMP_VELOCITY(): number {
    return Math.sqrt(2 * this.GRAVITY * this.ROOF_JUMP_HEIGHT);
  },
  /** Bậc cao tối đa xe tự leo lên (dốc / nóc xe tải kế tiếp) */
  STEP_UP: 0.9,
  /** Thấp hơn mặt nóc xe tải quá mức này = tông vào thành xe */
  SIDE_HIT_TOLERANCE: 0.45,
  /** Đang bay mà chạm mép nóc (thấp hơn mặt nóc ≤ mức này) thì bám leo lên chạy tiếp thay vì thua */
  AIR_CLIMB: 1.0,
  /** Vẫn nhảy được trong khoảng ngắn sau khi rời mép nóc xe */
  COYOTE_SEC: 0.1,
} as const;

export type AvoidAction = 'lane' | 'jump' | 'slide' | 'ramp' | 'none';
export type Biome = 'city' | 'residential';
/** Các địa danh TP.HCM đặc biệt trong chế độ Endless (Đợt 1 + Đợt 2: 8 địa danh biểu tượng) */
export type SaigonZone =
  | 'bason'
  | 'thuthiem'
  | 'benthanh'
  | 'ducba'
  | 'buudien'
  | 'landmark81'
  | 'bitexco'
  | 'nguyenhue';

export const SAIGON = {
  /** Số segment cho mỗi khối địa danh / khu vực trong Endless */
  ZONE_SEGMENTS: 4,
  /** Cầu Ba Son & Đại lộ Landmark 81: lướt gió thoáng hơn */
  BASON_SPEED_MULT: 1.12,
  BASON_VEHICLE_KEEP_RATIO: 0.72,
  LANDMARK81_SPEED_MULT: 1.1,
  LANDMARK81_VEHICLE_KEEP_RATIO: 0.78,
  NGUYENHUE_VEHICLE_KEEP_RATIO: 0.75,
  /** Số cụm tiền thưởng bổ sung mỗi segment ở các khu phố sầm uất / tài chính */
  BENTHANH_BONUS_MONEY_ROWS: 5,
  BITEXCO_BONUS_MONEY_ROWS: 5,
  NGUYENHUE_BONUS_MONEY_ROWS: 5,
  BUUDIEN_BONUS_MONEY_ROWS: 4,
  DUCBA_BONUS_MONEY_ROWS: 3,
  /** Tên & mô tả ngắn hiện trên banner HUD khi xe tiến vào địa danh */
  INFO: {
    bason: { name: 'CẦU BA SON', sub: 'Sông Sài Gòn · Lướt gió tăng tốc' },
    thuthiem: { name: 'HẦM THỦ THIÊM', sub: 'Hầm sông Sài Gòn · Tự bật đèn pha' },
    benthanh: { name: 'CHỢ BẾN THÀNH', sub: 'Cửa Nam biểu tượng · Nhiều tiền hơn' },
    ducba: { name: 'NHÀ THỜ ĐỨC BÀ', sub: 'Công xã Paris · Rợp bóng công viên 30/4' },
    buudien: { name: 'BƯU ĐIỆN THÀNH PHỐ', sub: 'Kiến trúc Pháp cổ · Đại lộ thư báo' },
    landmark81: { name: 'LANDMARK 81', sub: 'Đỉnh cao Sài Gòn · Lướt gió ven sông' },
    bitexco: { name: 'THÁP BITEXCO', sub: 'Phố Tài Chính Q.1 · Mưa tiền mệnh giá lớn' },
    nguyenhue: { name: 'PHỐ ĐI BỘ NGUYỄN HUỆ', sub: 'Quảng trường nhạc nước & Chung cư 42' },
  } as const satisfies Record<SaigonZone, { name: string; sub: string }>,
} as const;

export interface ObstacleSpec {
  readonly avoid: AvoidAction;
  readonly width: number;
  readonly height: number;
  readonly length: number;
  /** Độ cao đáy vật cản so với mặt đường (0 cho vật dưới đất, > 0.9 cho vật treo chui) */
  readonly yBottom: number;
  readonly color: number;
  readonly accentColor: number;
  /** Cho phép phủ nhiều làn (1–3 làn) qua thuộc tính lanes[] */
  readonly multiLane: boolean;
  /** Nếu giới hạn chỉ xuất hiện ở 1 biome cụ thể */
  readonly onlyBiome?: Biome;
}

/**
 * 10 loại vật cản cốt lõi theo GDD & Phase 3.
 * Vật cản chui có yBottom = 1.05m: đứng (1.55m) sẽ vấp, chui (0.775m) sẽ lọt an toàn.
 * Vật cản nhảy có height <= 0.78m: nhảy đỉnh 1.6m sẽ vượt qua thoải mái.
 */
export const OBSTACLES = {
  // Nhóm ĐỔI LÀN
  motorbike: {
    avoid: 'lane',
    width: 0.85,
    height: 1.45,
    length: 2.0,
    yBottom: 0,
    color: 0xb83b5e,
    accentColor: 0xff6b6b,
    multiLane: false,
  },
  taxi: {
    avoid: 'lane',
    width: 1.6,
    height: 1.5,
    length: 4.0,
    yBottom: 0,
    color: 0xe6b800,
    accentColor: 0x1e222d,
    multiLane: false,
  },
  bus: {
    avoid: 'lane',
    width: 1.85,
    height: 2.75,
    length: 6.2,
    yBottom: 0,
    color: 0x2a7de1,
    accentColor: 0xf4ebd9,
    multiLane: false,
  },
  cargoTricycle: {
    avoid: 'lane',
    width: 1.38,
    height: 1.65,
    length: 3.1,
    yBottom: 0,
    color: 0x5d7a47,
    accentColor: 0xc99a5b,
    multiLane: false,
  },

  // Nhóm NHẢY
  pothole: {
    avoid: 'jump',
    width: 1.55,
    height: 0.24,
    length: 1.7,
    yBottom: 0,
    color: 0x161a24,
    accentColor: 0xff7a2f,
    multiLane: false,
  },
  lowBarrier: {
    avoid: 'jump',
    width: 1.75,
    height: 0.7,
    length: 0.55,
    yBottom: 0,
    color: 0xe23b2e,
    accentColor: 0xf4ebd9,
    multiLane: true,
  },
  streetVendor: {
    avoid: 'jump',
    width: 1.48,
    height: 0.76,
    length: 1.35,
    yBottom: 0,
    color: 0xd97724,
    accentColor: 0xf5d90a,
    multiLane: false,
  },

  // Nhóm CHUI (treo cao yBottom = 1.05m)
  hangingSign: {
    avoid: 'slide',
    width: 1.9,
    height: 1.05,
    length: 0.45,
    yBottom: 1.05,
    color: 0xff4d9d,
    accentColor: 0x29e3f0,
    multiLane: true,
  },
  boomGate: {
    avoid: 'slide',
    width: 1.95,
    height: 0.34,
    length: 0.3,
    yBottom: 1.05,
    color: 0xf5d90a,
    accentColor: 0x121212,
    multiLane: true,
  },
  clothesline: {
    avoid: 'slide',
    width: 1.95,
    height: 0.68,
    length: 0.28,
    yBottom: 1.05,
    color: 0x62d2a2,
    accentColor: 0xf4ebd9,
    multiLane: true,
    onlyBiome: 'residential',
  },

  // Nhóm NHẢY bổ sung
  barrels: {
    // Thùng phuy đổ lăn lóc nằm ngang
    avoid: 'jump',
    width: 1.8,
    height: 0.7,
    length: 0.9,
    yBottom: 0,
    color: 0x2563eb,
    accentColor: 0xf5d90a,
    multiLane: true,
  },
  fallenPole: {
    // Cột điện đổ nằm sát đất chắn ngang (nhảy)
    avoid: 'jump',
    width: 1.9,
    height: 0.5,
    length: 0.55,
    yBottom: 0,
    color: 0x9ca3af,
    accentColor: 0x29e3f0,
    multiLane: true,
  },
  // Nhóm CHUI bổ sung
  brokenPole: {
    // Cột điện gãy gác chéo ngang đường, chừa khe dưới (chui)
    avoid: 'slide',
    width: 1.95,
    height: 0.5,
    length: 0.55,
    yBottom: 1.05,
    color: 0x9ca3af,
    accentColor: 0x29e3f0,
    multiLane: true,
  },
  // Biển quảng cáo bị cướp tông sập, gác chéo ngang đường (chui)
  fallenBillboard: {
    avoid: 'slide',
    width: 1.95,
    height: 0.9,
    length: 0.5,
    yBottom: 1.05,
    color: 0x1f2937,
    accentColor: 0xff4d9d,
    multiLane: true,
  },
  // Giàn giáo công trình bị cướp húc đổ: ống thép + ván nằm ngang đường (nhảy)
  scaffoldDebris: {
    avoid: 'jump',
    width: 1.85,
    height: 0.62,
    length: 1.2,
    yBottom: 0,
    color: 0x9ca3af,
    accentColor: 0x16a34a,
    multiLane: true,
  },
  // Xe tải có dốc sau: chạy lên dốc, lướt trên nóc thùng; tông hông / đầu cabin là thua
  rampTruck: {
    avoid: 'ramp',
    width: 2.0,
    height: 2.35,
    length: 13.6,
    yBottom: 0,
    color: 0x334155,
    accentColor: 0xf5d90a,
    multiLane: false,
  },
  // Xe container không dốc: chỉ lên được bằng cách chạy nối từ nóc xe trước (chuỗi xe tải)
  containerTruck: {
    avoid: 'ramp',
    width: 2.0,
    height: 2.35,
    length: 11.4,
    yBottom: 0,
    color: 0x0f766e,
    accentColor: 0x29e3f0,
    multiLane: false,
  },
  // Ngã tư: chỉ là cảnh (đường ngang, vạch qua đường, đèn vàng nháy), không va chạm
  crossroad: {
    avoid: 'none',
    width: 6.6,
    height: 0,
    length: 12,
    yBottom: 0,
    color: 0x343a4d,
    accentColor: 0xf5d90a,
    multiLane: true,
  },
  // Ô tô con 4 chỗ (đổi làn)
  // Đồ cướp hất xuống đường ở pha ném: thùng phi lăn về phía người chơi / bao cát (đều nhảy qua)
  rollingBarrel: {
    avoid: 'jump',
    width: 1.5,
    height: 0.66,
    length: 0.7,
    yBottom: 0,
    color: 0x2563eb,
    accentColor: 0xf5d90a,
    multiLane: false,
  },
  sandbags: {
    avoid: 'jump',
    width: 1.7,
    height: 0.62,
    length: 0.75,
    yBottom: 0,
    color: 0xb79a6a,
    accentColor: 0x8b7146,
    multiLane: false,
  },
  // Xe ngược chiều bị cướp ném bom mất lái: nằm ngang chặn 2 làn (chỉ sinh động ở pha ném đồ)
  wreck: {
    avoid: 'lane',
    width: 1.7,
    height: 1.42,
    length: 1.9,
    yBottom: 0,
    color: 0xe5e7eb,
    accentColor: 0xff2a1f,
    multiLane: true,
  },
  // Xe ưu tiên ngược chiều tốc độ cao (EmergencySystem sinh động, không đặt trong segment)
  ambulance: {
    avoid: 'lane',
    width: 1.8,
    height: 2.3,
    length: 5.2,
    yBottom: 0,
    color: 0xf8fafc,
    accentColor: 0xff2a1f,
    multiLane: false,
  },
  fireTruck: {
    avoid: 'lane',
    width: 1.9,
    height: 2.6,
    length: 7.0,
    yBottom: 0,
    color: 0xc8161d,
    accentColor: 0xf5f5f5,
    multiLane: false,
  },
  sedan: {
    avoid: 'lane',
    width: 1.62,
    height: 1.42,
    length: 4.2,
    yBottom: 0,
    color: 0xe5e7eb,
    accentColor: 0xff2a1f,
    multiLane: false,
  },
  // Xe khách giường nằm (dài, cao — đổi làn)
  coach: {
    avoid: 'lane',
    width: 1.9,
    height: 3.0,
    length: 8.4,
    yBottom: 0,
    color: 0xf8fafc,
    accentColor: 0xdc2626,
    multiLane: false,
  },
  // Người đi bộ sang đường: từ vỉa hè bước ra rồi khựng lại giữa làn (đổi làn)
  pedestrian: {
    avoid: 'lane',
    width: 0.6,
    height: 1.6,
    length: 0.6,
    yBottom: 0,
    color: 0xf59e0b,
    accentColor: 0xffffff,
    multiLane: false,
  },
  // Chân cầu vượt (trụ bê tông chặn 1 làn); mặt cầu là cảnh `overpass`
  overpassPillar: {
    avoid: 'lane',
    width: 1.5,
    height: 5.6,
    length: 1.4,
    yBottom: 0,
    color: 0x9ca3af,
    accentColor: 0xf5d90a,
    multiLane: false,
  },
  // Mặt cầu vượt bắc ngang trên cao (chỉ là cảnh). Trong segment JSON: { "type": "overpass", "lane": <làn trống> }
  overpass: {
    avoid: 'none',
    width: 6.6,
    height: 0,
    length: 6,
    yBottom: 0,
    color: 0x9ca3af,
    accentColor: 0xf5d90a,
    multiLane: true,
  },
} as const satisfies Record<string, ObstacleSpec>;

/** Biển cảnh báo cách né trên làn (nhảy / chui / né) */
export const HAZARD = {
  BLINK_COUNT: 3,
  BLINK_PERIOD: 0.3,
  /** Đặt phía trước người chơi bao nhiêu mét */
  AHEAD: 15,
} as const;

/** Đồ họa nâng cao (bóng đổ, bloom, độ sâu trường ảnh) — bật/tắt trong Cài đặt */
export const GRAPHICS = {
  SHADOW_MAP_MEDIUM: 1024,
  SHADOW_MAP_HIGH: 2048,
  /** Hộp chiếu bóng quanh người chơi (mét) */
  SHADOW_HALF_WIDTH: 14,
  SHADOW_HALF_LENGTH: 34,
  /** Vị trí đèn trăng so với người chơi */
  SUN_OFFSET: [10, 26, 8] as const,
  BLOOM_STRENGTH: 0.55,
  BLOOM_RADIUS: 0.4,
  BLOOM_THRESHOLD: 0.82,
  /** DOF: tiêu điểm (m), khẩu độ & độ nhoè tối đa — nhẹ để không mỏi mắt */
  DOF_FOCUS: 9,
  DOF_APERTURE: 0.00025,
  DOF_MAX_BLUR: 0.006,
} as const;

/** Người dân trên vỉa hè */
/** Emote NPC (vuốt tóc 💁) */
export const EMOTE = {
  /** Xác suất mỗi giây 1 NPC rảnh bắt đầu vuốt tóc */
  HAIR_FLIP_RATE: 0.07,
} as const;

export const CROWD = {
  COUNT: 10,
  SPAWN_MIN_AHEAD: 25,
  SPAWN_MAX_AHEAD: 130,
  RECYCLE_BEHIND: 12,
  CHEER_DIST: 14,
  ANIMATE_DIST: 60,
  WALK_SPEED: 1.2,
} as const;

/** Thông tin dự án: đơn vị thực hiện + link mã nguồn và trang CLB (hiện ở hộp Credit) */
export const PROJECT = {
  AUTHOR: 'CLB Lập trình trên thiết bị di động',
  AUTHOR_SHORT: 'MPC',
  GITHUB_URL: 'https://github.com/mpc-ou/minigame-task-force-141',
  FACEBOOK_URL: 'https://www.facebook.com/CLBLapTrinhTrenThietBiDiDong',
  LICENSE: 'MIT',
} as const;

/**
 * Link CLB: lần đầu ngã xe sẽ mời mở trang CLB; bấm mở → hồi sinh ngay và từ đó mỗi ván được 1 lần hồi sinh.
 * Để trống URL = tắt tính năng. Có thể đặt lúc build bằng biến môi trường VITE_CLUB_URL (ưu tiên hơn).
 */
/** Máy ảnh chụp ảnh chia sẻ (PhotoCamera): lệch [ngang, cao, dọc] so với xe mình, -dọc = phía trước */
export const SHARE_PHOTO = {
  FOV: 42,
  OFFSET: [1.7, 1.45, -4.6] as readonly [number, number, number],
  LOOK_Y: 1.0,
  LOOK_DZ: -0.4,
} as const;

export const CLUB = {
  URL: `${PROJECT.FACEBOOK_URL}?action=like`,
  NAME: PROJECT.AUTHOR,
  /** Bất tử sau khi hồi sinh (giây) */
  REVIVE_INVINCIBLE_SEC: 2.5,
  /** Dọn vật cản phía trước khi hồi sinh (mét) */
  REVIVE_CLEAR_AHEAD: 60,
} as const;

/** Viền phát sáng quanh vật thể (inverted hull) */
/** Đèn tĩnh cho vật cản (tự phát sáng nhẹ theo màu của nó) để ban đêm nhìn rõ, kể cả ổ gà */
export const OBSTACLE_LIGHT = {
  SELF_LIGHT: 0.32,
} as const;

export const OUTLINE = {
  /** Đỏ: đồ nguy hiểm (thùng phuy, bom, phóng lợn, két bia) */
  DANGER_COLOR: 0xff2a2a,
  /** Xanh lá nhạt: vật phẩm buff */
  BUFF_COLOR: 0x5cff8a,
  THICKNESS: 0.045,
  OPACITY: 0.85,
  PULSE_SPEED: 7,
  /** Vật cản segment được tô viền đỏ + báo biển cảnh báo khi tới gần */
  DANGER_OBSTACLES: ['barrels'] as readonly string[],
  /** Hiện biển cảnh báo khi còn cách vật nguy hiểm bấy nhiêu giây */
  WARN_LEAD_SEC: 1.7,
} as const;

/** Nhịp cutscene & phụ đề */
export const CUTSCENE = {
  /** Màn hẹp hơn tỉ lệ này (dọc điện thoại) thì nới FOV cutscene để giữ góc nhìn ngang; trần FOV dọc */
  FOV_REF_ASPECT: 1.0,
  FOV_MAX: 88,
  /** Shot nối tiếp góc máy cũ: camera cũ xa hơn bấy nhiêu mét (chơi lại từ chỗ ngã) thì nhảy thẳng, không tua lại */
  FROM_CAMERA_MAX_DIST: 30,
  /** Kết ngập nước: quầy MPC lùi sâu vào sân trường Nhà Bè thêm bấy nhiêu mét */
  FLOOD_BOOTH_DX: 4.5,
  /** Kéo dài mọi shot (cho kịp đọc) */
  PACE: 1.35,
  /** Tốc độ đọc tối thiểu & thời gian đệm mỗi câu */
  READ_CHARS_PER_SEC: 15,
  READ_PAD_SEC: 1.0,
  /** Tốc độ gõ chữ phụ đề */
  TYPE_CHARS_PER_SEC: 45,
  /** Nút Bỏ qua chỉ hoạt động sau bấy nhiêu giây (tránh lỡ tay khi đang vuốt / bấm húc) */
  SKIP_ARM_SEC: 1.2,
} as const;

/** Âm thanh nhịp gameplay */
export const SFX_TIMING = {
  /** Còi hụ CSGT lặp lại trong lúc Dọn đường */
  CSGT_SIREN_INTERVAL: 1.4,
} as const;

/** Thời tiết ngẫu nhiên mỗi ván */
export const WEATHER = {
  /** Trọng số chọn: quang đãng / mưa / giông có sét / sương mù */
  WEIGHTS: { clear: 45, rain: 30, storm: 10, fog: 15 },
  MAX_DROPS: 900,
  FALL_SPEED: 26,
  WIND: -2.5,
  /** Vùng mưa quanh camera (mét) */
  AREA_X: 14,
  AREA_Y: 14,
  AREA_Z_FRONT: -45,
  AREA_Z_BACK: 4,
  RAIN_SKY: 0x0e1424,
  FOG_COLOR: 0x2a3248,
  FOG_NEAR: 18,
  FOG_FAR: 90,
  LIGHTNING_MIN: 6,
  LIGHTNING_MAX: 14,
} as const;

/**
 * Bảng xếp hạng (mockapi.io). `:endpoint` được thay bằng ENDPOINT.
 * Cần tạo resource tên ENDPOINT trên mockapi với các trường: playerId, name, score (number), mode, updatedAt (number).
 */
export const LEADERBOARD = {
  BASE_URL: 'https://6b102056c997849d0c516db2.mockapi.io/:endpoint',
  ENDPOINT: 'taskforce141',
  /** Số bản ghi tối đa trên mockapi (100), chia 50/50: tối đa 50 Casual + 50 Endless */
  MAX_RECORDS: 100,
  MAX_PER_MODE: 50,
  TOP_LIMIT: 50,
  TIMEOUT_MS: 8000,
} as const;

/** Nhịp tạm dừng: chơi tiếp thì thời gian chạy chậm 0,1 rồi tăng dần về 1 */
export const PAUSE = {
  RESUME_FROM: 0.1,
  RESUME_RAMP_SEC: 1.4,
} as const;

/** Phố xuất phát: đồn công an + cảnh đời thường ở menu */
export const MENU_SCENE = {
  /** Đồn công an ở lề phải, phía sau vạch xuất phát */
  STATION_Z: 16,
  /** Xe CSHS đỗ sát lề trước cửa đồn */
  BIKE_X: 2.3,
  /** Trường ĐH Mở sát lề trái: tâm toà nhà ở z này, mặt tiền lùi khỏi mép vỉa hè bấy nhiêu mét */
  CAMPUS_Z: -30,
  CAMPUS_SETBACK: 1.6,
  /** Mỗi góc máy menu giữ bao lâu & thời gian chuyển góc */
  SHOT_SEC: 7,
  BLEND_SEC: 1.8,
} as const;

/**
 * Xe cấp cứu / cứu hoả lao NGƯỢC CHIỀU tốc độ cao (Phase 1–2 Casual, mọi pha Endless).
 * Sinh cách người chơi (tốc độ mình + SPEED) × WARN_SEC để luôn đủ thời gian né sau khi nghe còi + thấy biển cảnh báo.
 */
export const EMERGENCY = {
  FIRST_SEC: 22,
  INTERVAL_MIN: 16,
  INTERVAL_MAX: 28,
  /** Tốc độ xe ưu tiên lao về phía người chơi (m/s) */
  SPEED: 20,
  /** Thời gian từ lúc cảnh báo tới lúc xe tới chỗ người chơi (giây) */
  WARN_SEC: 2.0,
  /** Tỉ lệ xe cứu hoả (còn lại là cấp cứu) */
  FIRE_CHANCE: 0.4,
  /** Không có làn sạch để sinh thì thử lại sau (giây) */
  RETRY_SEC: 2,
} as const;

/** Easter egg huy hiệu OU (chỉ chế độ Thường) */
export const EASTER_EGG = {
  /** Số huy hiệu mỗi ván và thời điểm (giây chơi) huy hiệu xuất hiện phía trước */
  BADGE_TIMES: [16, 41, 68, 104, 142],
  /** Huy hiệu hiện ở khoảng cách (giây chạy) phía trước người chơi */
  BADGE_AHEAD_SEC: 3.2,
  /** Tỉ lệ huy hiệu treo cao (phải nhảy mới lấy được) */
  HIGH_CHANCE: 0.45,
  GROUND_Y: 0.9,
  HIGH_Y: 2.3,
  /** Bán kính nhặt (m) */
  PICK_RADIUS: 1.0,
  /** Đã mở easter egg: tỉ lệ ván Thường gặp mưa ngập */
  FLOOD_CHANCE: 0.33,
  /** Nước dâng lên tới mức này (m) trong FLOOD_RISE_SEC giây */
  FLOOD_LEVEL: 0.13,
  FLOOD_RISE_SEC: 7,
} as const;

/** Xe cộ qua lại ở phố xuất phát (cảnh menu, chỉ trang trí) */
export const MENU_TRAFFIC = {
  SPAWN_MIN_SEC: 1.1,
  SPAWN_MAX_SEC: 2.6,
  /** Làn cùng chiều (-Z) & ngược chiều (+Z); tránh x ≈ 2,3 nơi xe CSHS đỗ */
  SAME_X: 0.6,
  ONCOMING_X: -1.5,
  /** Xe xuất hiện / biến mất ở 2 đầu đoạn phố */
  Z_NEAR: 45,
  Z_FAR: -75,
} as const;

/** Chế độ Tự chơi (bot) — không tính điểm */
export const AUTOPILOT = {
  /** Nhìn trước bao nhiêu giây đường chạy */
  LOOK_SEC: 1.3,
  /** Bắt đầu đổi làn khi vật chặn còn cách ~ giây */
  LANE_REACT_SEC: 0.75,
  JUMP_LEAD_SEC: 0.3,
  SLIDE_LEAD_SEC: 0.26,
  ACTION_COOLDOWN: 0.13,
  MASH_INTERVAL: 0.15,
} as const;

/** Màn hướng dẫn lần đầu (không tính điểm, không thua) */
export const TUTORIAL = {
  /** Tốc độ chạy cố định (m/s) */
  SPEED: 15,
  /** Hệ số thời gian khi chờ người chơi thao tác */
  SLOW_SCALE: 0.12,
  /** Độ nhanh chuyển chậm ↔ thường */
  SLOW_EASE: 10,
} as const;

/** Hiệu ứng hạt */
export const FX = {
  MAX_HOT: 500,
  MAX_SOLID: 320,
  MAX_SMOKE: 220,
  /** Khoảng thời gian giữa 2 lần bắn tia lửa khi xe chui (cà gác chân xuống đường) */
  SLIDE_SPARK_INTERVAL: 0.05,
} as const;

/** Giao thông chạy: xe chạy theo "điểm gặp" để độ công bằng của segment giữ nguyên */
export const TRAFFIC = {
  /**
   * z = zThiếtKế + k·kẹp(zNgườiChơi − zThiếtKế): lúc người chơi chạy ngang qua, xe đúng vị trí thiết kế.
   * Cùng chiều: k dương (xe chạy bằng ~22% tốc độ người chơi). Ngược chiều: k âm (lao tới).
   */
  K_SAME: 0.22,
  K_ONCOMING: -0.35,
  /** Xa hơn khoảng này xe đứng chờ (ẩn trong sương) */
  ENGAGE_DIST: 70,
  /** Sau khi đã vượt qua, ngừng tính quãng chạy thêm */
  PASSED_DIST: -40,
} as const;

/** Người đi bộ sang đường */
export const PEDESTRIAN = {
  /** Bắt đầu bước ra khi người chơi còn cách ~2,2 giây */
  TRIGGER_SEC: 2.2,
  /** Thời gian bước từ mép vỉa hè vào giữa làn */
  WALK_SEC: 1.5,
} as const;

/** Cầu vượt: sau chân cầu phải trống một khoảng để kịp thấy vật cản phía trước */
export const OVERPASS = {
  DECK_Y: 5.6,
  MIN_CLEAR_AFTER: 28,
} as const;

/** Hình dạng xe tải (mét). Dốc ở đuôi (+Z, phía người chơi), cabin ở đầu (-Z) */
export const TRUCK = {
  RAMP_LEN: 3.8,
  CARGO_LEN: 7.6,
  CAB_LEN: 2.2,
  DECK_H: 2.35,
  CAB_H: 2.05,
  /** Thưởng điểm khi lướt trên nóc thùng */
  SURF_SCORE: 40,
} as const;

/** Ngã tư: xe từ đường ngang lao ra phanh gấp chặn làn */
export const CROSS = {
  /** Lao ra khi người chơi còn cách ~1,45 giây */
  TRIGGER_SEC: 1.45,
  DASH_SEC: 0.55,
  /** Xe đứng chờ trên đường ngang cách mép đường bao xa */
  WAIT_OFFSET_X: 9,
} as const;

/** Cướp thả đồ khi truy đuổi (Phase 1 / Endless Truy đuổi) */
export const DROP = {
  START_SEC: 12,
  INTERVAL_MIN: 6,
  INTERVAL_MAX: 9,
  /** Không thả đồ chồng lên vật cản segment trong bán kính này (m) */
  CLEAR_RADIUS: 10,
  /** Thời gian cột điện đổ xuống (giây) */
  POLE_FALL_SEC: 0.85,
  /** Dấu chấm than nháy ở chỗ sắp đổ trước khi vật xuất hiện (giây) */
  WARN_LEAD_SEC: 0.9,
} as const;

/** Chế độ Endless: vòng = Truy đuổi 60s + Áp sát 30s */
export const ENDLESS = {
  /** Thời lượng mỗi pha; hết giờ thì pha chỉ đổi khi người chơi tới giữa đoạn đường trống chuyển pha */
  CHASE_SEC: 60,
  CLOSE_SEC: 30,
  /** Đoạn đường trống chuyển pha: dài ít nhất BREATHER_MIN_LEN m hoặc BREATHER_SEC giây chạy */
  BREATHER_MIN_LEN: 120,
  BREATHER_SEC: 4.5,
  SPEED_BASE: 18,
  SPEED_STEP: 2,
  SPEED_CAP: 44,
  THROW_BASE_SEC: 1.9,
  THROW_DECAY: 0.9,
  THROW_MIN_SEC: 0.95,
  BIOME_SWITCH_SEGMENTS: 4,
  /** Gap đầu mỗi pha Truy đuổi & tốc độ thu hẹp tự nhiên */
  CHASE_GAP_START: 110,
  /** Tỉ lệ segment độ khó 3 tăng theo vòng (vòng 1 = 0.2, +0.1/vòng, tối đa 0.7) */
  HARD_RATIO_BASE: 0.2,
  HARD_RATIO_STEP: 0.1,
  HARD_RATIO_MAX: 0.7,
} as const;

/** Nâng cấp buff (chỉ áp dụng trong Endless) */
export const UPGRADE = {
  MAX_LEVEL: 10,
  BASE_COST: 500_000,
  COST_MULT: 1.5,
  /** Làm tròn giá tới 1.000đ */
  ROUND_TO: 1_000,
} as const;

export type ObstacleType = keyof typeof OBSTACLES;

export const SEGMENT = {
  /** Chiều dài cố định mỗi segment (mét) */
  LENGTH: 120,
  /** Khoảng trống an toàn đầu & cuối mỗi segment (mét) */
  SAFE_MARGIN: 10,
  /** Luôn giữ 3 segment hoạt động phía trước người chơi */
  ACTIVE_AHEAD_COUNT: 3,
  /** Tạo sẵn tối đa bấy nhiêu vật cản mỗi loại lúc tải game (đỡ khựng khi gặp lần đầu) */
  PREWARM_MAX: 6,
  /** Khoảng đệm sau lưng trước khi dọn segment cũ */
  DESPAWN_BEHIND_PLAYER: 20,
  /** Thời gian phản xạ tối thiểu giữa 2 hàng vật cản (giây) */
  MIN_ROW_GAP_TIME: 0.6,
  /** Tốc độ tham chiếu tối đa (Phase 2 Casual = 28 m/s) khi validate khoảng cách hàng */
  VALIDATE_MAX_SPEED: 28,
  /** Không lặp lại segment trong N lần gần nhất (khi đủ số lượng segment) */
  NO_REPEAT_HISTORY: 3,
  /**
   * Giãn segment theo tốc độ: trên STRETCH_REF_SPEED m/s, khoảng cách giữa các hàng vật cản
   * nhân theo tốc độ / STRETCH_REF_SPEED (tối đa STRETCH_MAX) → thời gian phản xạ giữ nguyên khi chạy nhanh.
   * Chuỗi xe tải giữ nguyên khoảng nối (vẫn nhảy nối nóc thùng được).
   */
  STRETCH_REF_SPEED: 24,
  STRETCH_MAX: 1.6,
  /** Làm tròn hệ số giãn theo bước này để dùng lại bản đã giãn (cache) */
  STRETCH_STEP: 0.05,
} as const;

export const COLLISION = {
  /** Hitbox vật cản nhỏ hơn hình vẽ 10% để công bằng */
  OBSTACLE_HITBOX_SHRINK: 0.1,
  /** Cửa sổ thời gian (giây) để tính Near-miss khi đi sát làn kề */
  NEAR_MISS_TIME_WINDOW: 0.2,
  /** Rung camera khi va chạm */
  CAMERA_SHAKE_DURATION: 0.4,
  /** Rung điện thoại khi thua (ms) */
  VIBRATE_CRASH_MS: 180,
  CAMERA_SHAKE_INTENSITY: 0.32,
  /**
   * Chạm nhẹ góc cạnh: đang đổi làn mà chỉ cạ mép vật cản (phần chồng ngang < GRAZE_X_RATIO bề ngang xe)
   * → không thua, bật về làn cũ, choáng GRAZE_STUN_SEC giây (không nhận lệnh, tốc độ tụt còn GRAZE_SPEED_FACTOR rồi hồi dần)
   */
  GRAZE_X_RATIO: 0.45,
  GRAZE_STUN_SEC: 0.5,
  GRAZE_SPEED_FACTOR: 0.7,
  VIBRATE_GRAZE_MS: 50,
} as const;

export const CAMERA = {
  FOV: 60,
  NEAR: 0.1,
  /** Nới tầm nhìn xa để thấy Landmark 81 & Tháp Bitexco sừng sững trực diện ngay từ đầu khu vực (~450–770m) */
  FAR: 900,
  /** Vị trí camera tương đối so với người chơi (sau lưng, hơi cao) */
  OFFSET_X: 0,
  OFFSET_Y: 4.4,
  OFFSET_Z: 7.4,
  /** Điểm nhìn phía trước người chơi (~góc nhìn xuống 15°) */
  LOOK_AHEAD_Z: -9.0,
  LOOK_AT_Y: 0.0,
  /** Tỉ lệ camera bám ngang theo làn xe (mềm, tránh chao đảo quá mạnh) */
  FOLLOW_X_FACTOR: 0.55,
  /** Tốc độ lerp theo trục X của camera */
  FOLLOW_LERP: 10,
  /** Góc nghiêng nhẹ (roll, rad) của camera khi đổi làn */
  ROLL_MAX: 0.045,
  /** Ngẩng máy quay lên thêm (độ) để thấy xa hơn */
  PITCH_UP_DEG: 3,
  ROLL_LERP: 10,
  /** Camera kéo gần hơn ở Phase 2 (Áp sát) và Phase 3 (Đường đê) */
  /** Trên nóc xe tải: camera nâng theo mặt nóc + cao thêm, lùi ra và nhìn xa hơn để thấy thùng kế */
  ROOF_EXTRA_Y: 0.9,
  ROOF_PULLBACK_Z: 1.2,
  ROOF_LOOK_AHEAD_EXTRA: -5,
  /** Tốc độ bám độ cao nóc (càng lớn càng nhanh) */
  ROOF_LERP: 4,
  PHASE2_OFFSET_Y: 3.6,
  PHASE2_OFFSET_Z: 5.9,
  PHASE2_LOOK_AHEAD_Z: -12.0,
  PHASE3_OFFSET_Y: 3.1,
  PHASE3_OFFSET_Z: 5.2,
  PHASE3_LOOK_AHEAD_Z: -10.0,
} as const;

export const RENDER = {
  MAX_PIXEL_RATIO: 2,
  /** Trần mật độ điểm ảnh ở đồ hoạ THẤP (trước đây cứng 1x nên màn nét cao bị mờ dù để 100%) */
  LOW_PIXEL_RATIO: 1.5,
  /** Màu nền đêm xanh than theo tokens.css */
  SKY_COLOR: 0x111a33,
  FOG_COLOR: 0x18223f,
  FOG_NEAR: 45,
  FOG_FAR: 165,
  EXPOSURE: 1.0,
  HEMI_SKY: 0x9fb4ff,
  HEMI_GROUND: 0x3a3550,
  HEMI_INTENSITY: 1.0,
  AMBIENT_INTENSITY: 0.3,
  MOON_COLOR: 0xc7d4ff,
  MOON_INTENSITY: 0.95,
  /** Đèn pha xe máy phía trước (vàng ấm) */
  HEADLIGHT_COLOR: 0xffe49e,
  HEADLIGHT_INTENSITY: 26,
  HEADLIGHT_DISTANCE: 46,
  HEADLIGHT_ANGLE: Math.PI / 5.5,
  HEADLIGHT_PENUMBRA: 0.55,
  /** Quầng sáng đèn đường hắt xuống mặt đường */
  ROAD_LIGHT_POOLS: false,
} as const;

/** Chơi ban ngày (nút tròn trong hộp Chọn chế độ) */
export const DAY = {
  SKY_COLOR: 0x9cc8f0,
  FOG_COLOR: 0xbcd3ea,
  FOG_NEAR: 60,
  FOG_FAR: 200,
  RAIN_SKY: 0x8e99a8,
  HEMI_SKY: 0xffffff,
  HEMI_GROUND: 0x8d8a7c,
  HEMI_INTENSITY: 1.35,
  AMBIENT_INTENSITY: 0.5,
  SUN_COLOR: 0xfff0d2,
  SUN_INTENSITY: 1.7,
  EXPOSURE: 1.0,
  /** Đèn pha xe ban ngày gần như tắt */
  HEADLIGHT_INTENSITY: 4,
  /** Ban ngày tắt hẳn đèn động (đèn pha, đèn hậu xe cướp) + Toả sáng (bloom) cho đỡ lag */
  LIGHTS_OFF: true,
  /** Phát sáng (emissive) còn bấy nhiêu phần ban ngày */
  EMISSIVE_SCALE: 0.2,
  /** Quét lại vật liệu mới sinh mỗi bấy nhiêu giây */
  SWEEP_SEC: 1.2,
} as const;

/** Cài đặt đồ họa nâng cao */
export const GRAPHICS_OPTIONS = {
  RENDER_SCALES: [0.5, 0.67, 0.75, 0.85, 1] as readonly number[],
  BRIGHTNESS_MIN: 0.6,
  BRIGHTNESS_MAX: 1.6,
} as const;

export const COLORS = {
  ASPHALT: 0x454c61,
  ASPHALT_ALT: 0x4a5166,
  LANE_MARKING: 0xe6e2d6,
  EDGE_LINE: 0xf5d90a,
  SIDEWALK: 0x6a7392,
  CURB_DARK: 0x3a4157,
  CURB_LIGHT: 0xd9dde8,
  PLAYER_BODY: 0x2f6fed,
  PLAYER_ACCENT: 0xf5d90a,
  THIEF_BODY: 0x14161f,
  THIEF_BAG: 0xc69a5b,
  THIEF_TAILLIGHT: 0xe23b2e,
  GATE_PILLAR: 0xf5d90a,
  GATE_BANNER: 0x29e3f0,
  BUFF_CSGT: 0xf5d90a,
  BUFF_CSCD: 0x4f6b3a,
  BUFF_VACUUM: 0xff4fd8,
  DEBUG_HITBOX: 0x29e3f0,
  /** Lớp (layer) riêng của khung hitbox debug: camera bật / tắt lớp này để hiện / ẩn */
  DEBUG_LAYER: 5,
  DEBUG_OBSTACLE_HITBOX: 0xe23b2e,
} as const;
