/**
 * Toàn bộ hằng số cấu hình cho Chiến Dịch 141.
 * Các phase sau sẽ bổ sung thêm tham số cân bằng vào file này.
 */

export const LOOP = {
  /** Bước cập nhật vật lý/logic cố định: 60Hz */
  FIXED_STEP: 1 / 60,
  /** Giới hạn delta mỗi frame (giây) để tránh nhảy vị trí khi chuyển tab */
  MAX_FRAME_DELTA: 0.1,
  /** Số bước update tối đa trong 1 frame để tránh vòng xoáy lag */
  MAX_SUBSTEPS: 5,
} as const;

export const ROAD = {
  LANE_WIDTH: 2.2,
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
  TILE_COUNT: 10,
  /** Khoảng cách sau lưng người chơi trước khi tái chế tile lên phía trước */
  RECYCLE_BEHIND_PLAYER: 24,
  /** Kích thước vạch kẻ làn nét đứt */
  DASH_LENGTH: 2.4,
  DASH_WIDTH: 0.12,
  DASH_GAP: 2.6,
} as const;

export const SPEED = {
  /** Tốc độ khởi điểm Casual Phase 1 (m/s) */
  BASE_SPEED: 14,
} as const;

export const PHASE_1 = {
  /** Tổng thời lượng Phase 1 (giây) */
  DURATION: 120,
  /** Tốc độ tăng theo bậc mỗi 15s: 14 -> 26 m/s */
  START_SPEED: 14,
  END_SPEED: 26,
  SPEED_STEP_INTERVAL: 15,
  /** Khoảng cách logic với tên cướp (mét) */
  GAP_INITIAL: 150,
  GAP_MIN: 30,
  GAP_MAX: 150,
  /** Tốc độ thu hẹp gap tự nhiên trong lúc truy đuổi bình thường (m/s) */
  GAP_NATURAL_CLOSE_RATE: 0.55,
  /** Mốc thời gian cướp dừng nghỉ mệt (giây) và thời gian nghỉ tối đa */
  REST_TIMES: [45, 90] as readonly number[],
  REST_MAX_DURATION: 6,
  /** Sau khi nghỉ mệt, cướp rồ ga giãn nhẹ trong thời gian ngắn để không bị dính chặt 30m */
  POST_REST_BOOST_DURATION: 2.2,
  POST_REST_BOOST_RATE: 14,
  /** Mốc chuyển khu vực Thành thị -> Khu dân cư (giây) */
  BIOME_SWITCH_TIME: 60,
  /** Chiều dài segment cổng chào chuyển khu vực (mét) */
  TRANSITION_GATE_LENGTH: 40,
} as const;

export const PHASE_2 = {
  /** Thời lượng Phase 2 — Áp sát (giây) */
  DURATION: 60,
  /** Tốc độ cố định Phase 2 (m/s) */
  SPEED: 28,
  /** Khoảng cách bám sát cướp (mét) */
  GAP_MIN: 12,
  GAP_MAX: 20,
  /** Giảm 50% xe cộ để nhường chỗ cho đồ cướp ném */
  VEHICLE_KEEP_RATIO: 0.5,
  /** Nhịp ném đồ: 0–30s mỗi 4s, 30–60s mỗi 2.5s */
  THROW_INTERVAL_EARLY: 4.0,
  THROW_INTERVAL_LATE: 2.5,
  /** 10s cuối có những đợt ném 2 món liên tiếp */
  DOUBLE_THROW_LAST_SEC: 10,
  DOUBLE_THROW_DELAY: 0.45,
  /** Thời gian cảnh báo trước khi bom nổ / súng bắn (giây) */
  BOMB_WARN_SEC: 1.2,
  BOMB_ACTIVE_SEC: 0.28,
  GUN_WARN_SEC: 1.0,
  GUN_ACTIVE_SEC: 0.24,
  /** Thông số túi đinh & két bia lăn */
  NAILS_HEIGHT: 0.34,
  NAILS_LENGTH: 1.4,
  CRATE_HEIGHT: 0.72,
  CRATE_LENGTH: 1.15,
  CRATE_ROLL_SPEED: 12,
} as const;

export const PHASE_3 = {
  /** Thời lượng Phase 3 — Hạ gục (giây) */
  DURATION: 10,
  /** Tốc độ chạy song song trên đường đê (m/s) */
  SPEED: 22,
  /** 30 lần bấm đầy thanh = thắng */
  TARGET_TAPS: 30,
  /** Ngừng bấm > IDLE_GRACE_SEC thì thanh tụt DECAY_PER_SEC nấc/giây */
  DECAY_PER_SEC: 2,
  IDLE_GRACE_SEC: 0.38,
} as const;

export const ENDLESS = {
  /** Mỗi vòng: Truy đuổi 60s -> Áp sát 30s */
  CHASE_DURATION: 60,
  CLOSEUP_DURATION: 30,
  /** Tốc độ bắt đầu 16 m/s, +2 mỗi vòng, trần 40 m/s (vòng 13+) */
  START_SPEED: 16,
  SPEED_PER_ROUND: 2,
  MAX_SPEED: 40,
  /** Nhịp ném đồ nhanh hơn 10%/vòng, tối thiểu 1,5s */
  THROW_BASE_INTERVAL: 4.0,
  THROW_DECAY_PER_ROUND: 0.9,
  THROW_MIN_INTERVAL: 1.5,
  /** Đổi biome mỗi 4 segment */
  SEGMENTS_PER_BIOME: 4,
} as const;

export const UPGRADE = {
  MAX_LEVEL: 10,
  BASE_PRICE: 500_000,
  PRICE_MULTIPLIER: 1.5,
  PRICE_ROUND_UNIT: 1_000,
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
  STAR_2_MIN_REMAINING_SEC: 3,
} as const;

export const STORAGE_KEYS = {
  SAVE: 'cd141.save',
  // Các key cũ (Phase 5–6) giữ lại để migrate sang cd141.save
  LEGACY_WALLET: 'cd141.wallet',
  LEGACY_PLAY_COUNT: 'cd141.playCount',
  LEGACY_CSGT_INTRO_SEEN: 'cd141.csgtIntroSeen',
} as const;

export type BuffType = 'csgt' | 'cscd' | 'vacuum';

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
  CSCD_ENDLESS_BASE_DURATION: 20,
  CSCD_DUPLICATE_BONUS: 100_000,

  /** Máy hút bụi */
  VACUUM_BASE_DURATION: 30,
  VACUUM_RADIUS: 15,
  VACUUM_PULL_SPEED: 34,

  /** Chu kỳ pity (giây) để tần suất xuất hiện ổn định & luôn gặp đủ 3 buff trong 120s */
  PITY: {
    CSGT_FIRST_SEC: 22,
    CSGT_INTERVAL_SEC: 48,
    CSCD_FIRST_SEC: 10,
    CSCD_INTERVAL_SEC: 34,
    VACUUM_FIRST_SEC: 16,
    VACUUM_INTERVAL_SEC: 56,
  },

  /** Hitbox nhặt buff trên đường */
  HITBOX_HALF_WIDTH: 0.82,
  HITBOX_HALF_HEIGHT: 0.75,
  HITBOX_HALF_LENGTH: 0.82,
  PICKUP_Y: 0.95,

  /** Key localStorage đánh dấu đã xem sự kiện thoại EV-CSGT */
  STORAGE_KEY_CSGT_INTRO: 'cd141.csgtIntroSeen',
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
} as const;

export type AvoidAction = 'lane' | 'jump' | 'slide';
export type Biome = 'city' | 'residential';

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
} as const satisfies Record<string, ObstacleSpec>;

export type ObstacleType = keyof typeof OBSTACLES;

export const SEGMENT = {
  /** Chiều dài cố định mỗi segment (mét) */
  LENGTH: 120,
  /** Khoảng trống an toàn đầu & cuối mỗi segment (mét) */
  SAFE_MARGIN: 10,
  /** Luôn giữ 3 segment hoạt động phía trước người chơi */
  ACTIVE_AHEAD_COUNT: 3,
  /** Khoảng đệm sau lưng trước khi dọn segment cũ */
  DESPAWN_BEHIND_PLAYER: 20,
  /** Thời gian phản xạ tối thiểu giữa 2 hàng vật cản (giây) */
  MIN_ROW_GAP_TIME: 0.6,
  /** Tốc độ tham chiếu tối đa (Phase 2 Casual = 28 m/s) khi validate khoảng cách hàng */
  VALIDATE_MAX_SPEED: 28,
  /** Không lặp lại segment trong N lần gần nhất (khi đủ số lượng segment) */
  NO_REPEAT_HISTORY: 3,
} as const;

export const COLLISION = {
  /** Hitbox vật cản nhỏ hơn hình vẽ 10% để công bằng */
  OBSTACLE_HITBOX_SHRINK: 0.1,
  /** Cửa sổ thời gian (giây) để tính Near-miss khi đi sát làn kề */
  NEAR_MISS_TIME_WINDOW: 0.2,
  /** Rung camera khi va chạm */
  CAMERA_SHAKE_DURATION: 0.4,
  CAMERA_SHAKE_INTENSITY: 0.32,
} as const;

export const CAMERA = {
  FOV: 60,
  NEAR: 0.1,
  FAR: 180,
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
  ROLL_LERP: 10,
  /** Camera kéo gần hơn ở Phase 2 (Áp sát) và Phase 3 (Đường đê) */
  PHASE2_OFFSET_Y: 3.6,
  PHASE2_OFFSET_Z: 5.9,
  PHASE2_LOOK_AHEAD_Z: -12.0,
  PHASE3_OFFSET_Y: 3.1,
  PHASE3_OFFSET_Z: 5.2,
  PHASE3_LOOK_AHEAD_Z: -10.0,
} as const;

export const RENDER = {
  MAX_PIXEL_RATIO: 2,
  /** Màu nền đêm xanh than theo tokens.css */
  SKY_COLOR: 0x0b1020,
  FOG_NEAR: 28,
  FOG_FAR: 135,
  /** Đèn pha xe máy phía trước (vàng ấm) */
  HEADLIGHT_COLOR: 0xffe49e,
  HEADLIGHT_INTENSITY: 18,
  HEADLIGHT_DISTANCE: 42,
  HEADLIGHT_ANGLE: Math.PI / 5.5,
  HEADLIGHT_PENUMBRA: 0.55,
} as const;

export const COLORS = {
  ASPHALT: 0x262a34,
  ASPHALT_ALT: 0x2a2e38,
  LANE_MARKING: 0xd8dce6,
  EDGE_LINE: 0xf5d90a,
  SIDEWALK: 0x1a2030,
  CURB_DARK: 0x151822,
  CURB_LIGHT: 0x4b5368,
  PLAYER_BODY: 0x2f6fed,
  PLAYER_ACCENT: 0xf5d90a,
  THIEF_BODY: 0x14161f,
  THIEF_BAG: 0xc69a5b,
  THIEF_TAILLIGHT: 0xe23b2e,
  GATE_PILLAR: 0xf5d90a,
  GATE_BANNER: 0x29e3f0,
  BUFF_CSGT: 0xf5d90a,
  BUFF_CSCD: 0x4f6b3a,
  BUFF_VACUUM: 0x29e3f0,
  DEBUG_HITBOX: 0x29e3f0,
  DEBUG_OBSTACLE_HITBOX: 0xe23b2e,
} as const;
