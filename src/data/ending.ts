/**
 * Cấu hình cảnh kết khi thắng (sửa trực tiếp file này): voucher rơi ra + toàn bộ thoại.
 * Đổi ưu đãi ở VOUCHER.PERCENT là tấm voucher 3D lẫn câu thoại cùng đổi theo.
 */

export interface EndingLine {
  /** Người nói (để trống = lời dẫn) */
  speaker?: string;
  text: string;
  /** Tiêu đề to giữa màn hình (tuỳ chọn) */
  title?: string;
}

/** Voucher gian hàng MPC rơi ra từ túi tên cướp */
export const VOUCHER = {
  /** Dòng trên của tấm voucher */
  BRAND: 'VOUCHER MPC',
  /** ĐỔI Ở ĐÂY: phần trăm giảm giá (vd 20 → tấm voucher hiện "-20%", thoại nói "giảm 20%") */
  PERCENT: 50,
  /**
   * Ưu đãi không phải phần trăm (vd 'mua 1 tặng 1', 'tặng 1 ly trà đá'): điền vào đây thì
   * dùng câu này cho cả voucher lẫn thoại, bỏ qua PERCENT. Để '' = dùng PERCENT.
   */
  CUSTOM_DEAL: '',
  /** Tên gian hàng nhắc trong thoại */
  SHOP: 'gian hàng MPC',
} as const;

const CUSTOM: string = VOUCHER.CUSTOM_DEAL;
/** Chữ to trên tấm voucher 3D */
export const VOUCHER_BADGE = CUSTOM ? CUSTOM.toUpperCase() : `-${VOUCHER.PERCENT}%`;
const DEAL = CUSTOM || `giảm ${VOUCHER.PERCENT}%`;
const DEAL_UPPER = DEAL.toUpperCase();
const DEAL_CAP = DEAL.charAt(0).toUpperCase() + DEAL.slice(1);

/** Thoại từng shot cảnh kết, theo thứ tự xuất hiện */
export const ENDING_LINES = {
  finalHit: { speaker: 'CSHS Tổ 141', text: 'Nhát cuối — dừng xe lại!' },
  thiefCrash: { speaker: 'Tên cướp', text: 'Áaa — mất lái rồi!!' },
  snackStudent: { speaker: 'Sinh viên ĐH Mở', text: 'Ơ kìa!! Cuốn bánh tráng của tui... mới cắn có một miếng!' },
  /** Kết ngập nước: cướp trượt trên nước đâm cột điện */
  poleHit: { speaker: 'Tên cướp', text: 'Trượt nước... ôm luôn cột điện... sao ở đâu mà nhiều thế...' },
  slideBlock: { text: 'Bẻ lái trượt ngang — chặn đầu!' },
  /** 1 bạn xem đứng gần đó 2 tay ôm đầu sau cú drift */
  absoluteCinema: { title: 'ABSOLUTE CINEMA', speaker: 'Người xem', text: 'Wow... ABSOLUTE CINEMA!!' },
  arrest: { title: 'BẮT GỌN!', speaker: 'CSHS Tổ 141', text: 'Nằm im! Cảnh sát đây — anh đã bị bắt!' },
  /** Cậu Vàng (chó bị cướp) thoát ra và "trả đũa" tên cướp */
  dogRevenge: { text: 'Cậu Vàng thoát được... và "trả đũa" tên cướp một bãi!' },
  voucher: { speaker: 'CSHS Tổ 141', text: `Ơ... trong túi nó rơi ra tấm VOUCHER ${DEAL_UPPER} ${VOUCHER.SHOP}!` },
  booth: {
    title: 'NHIỆM VỤ HOÀN THÀNH',
    speaker: 'Cô bán bánh tráng',
    text: `Voucher MPC hả? ${DEAL_CAP} luôn, bánh tráng trộn nóng hổi đây anh công an ơi!`,
  },
} as const satisfies Record<string, EndingLine>;
