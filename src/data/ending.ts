/**
 * Cấu hình cảnh kết khi thắng (sửa trực tiếp file này): voucher rơi ra + toàn bộ thoại.
 * Đổi ưu đãi ở VOUCHER (BADGE = chữ trên tấm voucher 3D, DEAL_TEXT = câu trong thoại).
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
  /** Chữ to trên tấm voucher: '-50%', '-30%', 'FREE'... */
  BADGE: '-50%',
  /** Ưu đãi nói trong thoại (viết thường): 'giảm 50%', 'mua 1 tặng 1', 'tặng 1 ly trà đá'... */
  DEAL_TEXT: 'giảm 50%',
  /** Tên gian hàng nhắc trong thoại */
  SHOP: 'gian hàng MPC',
} as const;

const DEAL = VOUCHER.DEAL_TEXT;
const DEAL_UPPER = DEAL.toUpperCase();
const DEAL_CAP = DEAL.charAt(0).toUpperCase() + DEAL.slice(1);

/** Thoại từng shot cảnh kết, theo thứ tự xuất hiện */
export const ENDING_LINES = {
  finalHit: { speaker: 'CSHS Tổ 141', text: 'Nhát cuối — dừng xe lại!' },
  thiefCrash: { speaker: 'Tên cướp', text: 'Áaa — mất lái rồi!!' },
  snackStudent: { speaker: 'Sinh viên ĐH Mở', text: 'Ơ kìa!! Cuốn bánh tráng của tui... mới cắn có một miếng!' },
  slideBlock: { text: 'Bẻ lái trượt ngang — chặn đầu!' },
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
