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

export const PLAYER = {
  /** Kích thước khối hộp đại diện người chơi trong Phase 1 */
  WIDTH: 0.85,
  HEIGHT: 1.55,
  LENGTH: 1.95,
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
} as const;
