/**
 * Cấu hình cảnh kết khi thắng chế độ Thường (sửa trực tiếp file này):
 * phiếu thưởng 3D rơi ra + thẻ nhận thưởng ở màn kết quả + toàn bộ thoại.
 */

export interface EndingLine {
  /** Người nói (để trống = lời dẫn) */
  speaker?: string;
  text: string;
  /** Tiêu đề to giữa màn hình (tuỳ chọn) */
  title?: string;
}

/** Phiếu thưởng gian hàng MPC rơi ra từ túi tên cướp khi thắng chế độ Thường */
export const VOUCHER = {
  /** Dòng trên của phiếu thưởng 3D */
  BRAND: 'PHIẾU THƯỞNG MPC',
  /** Số tiền thưởng nhận trực tiếp (hiện trong thoại & màn kết quả) */
  AMOUNT: '4.000đ',
  /** Chữ to trên phiếu thưởng 3D */
  BADGE: '+4.000Đ',
  /** Tiêu đề trên thẻ nhận quà ở màn kết quả (BẮT GỌN!) */
  REWARD_TITLE: 'PHẦN THƯỞNG HOÀN THÀNH CHẾ ĐỘ THƯỜNG',
  /** Ghi chú ngắn trên thẻ nhận quà để đưa BTC / gian hàng xác nhận */
  REWARD_NOTE: 'Đưa màn hình này cho BTC / gian hàng MPC để nhận thưởng',
  /** Tên gian hàng nhắc trong thoại */
  SHOP: 'gian hàng MPC',
} as const;

/** Chữ to trên phiếu thưởng 3D */
export const VOUCHER_BADGE: string = VOUCHER.BADGE;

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
  voucher: {
    speaker: 'CSHS Tổ 141',
    text: `Ơ... trong túi nó rơi ra PHIẾU THƯỞNG ${VOUCHER.AMOUNT.toUpperCase()} của ${VOUCHER.SHOP}!`,
  },
  booth: {
    title: 'NHIỆM VỤ HOÀN THÀNH',
    speaker: 'Cô bán bánh tráng',
    text: `Phiếu thưởng MPC hả? Gửi anh ${VOUCHER.AMOUNT} tiền thưởng kèm bánh tráng trộn nóng hổi luôn nha anh công an ơi!`,
  },
} as const satisfies Record<string, EndingLine>;
