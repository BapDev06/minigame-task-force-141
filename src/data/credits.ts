import { PROJECT } from '../config';

/**
 * Credit hiện trong menu (sửa trực tiếp file này).
 * Mỗi nhóm: tiêu đề + danh sách dòng (+ link tuỳ chọn).
 */
export interface CreditGroup {
  title: string;
  lines: readonly string[];
  links?: ReadonlyArray<{ label: string; url: string }>;
}

export const CREDITS: readonly CreditGroup[] = [
  { title: 'Chiến Dịch 141', lines: ['Mini game rượt đuổi xuyên phố đêm Việt Nam'] },
  {
    title: 'Thực hiện bởi',
    lines: [`${PROJECT.AUTHOR} (${PROJECT.AUTHOR_SHORT})`],
    links: [
      { label: 'Fanpage CLB', url: PROJECT.FACEBOOK_URL },
      { label: 'Mã nguồn GitHub', url: PROJECT.GITHUB_URL },
    ],
  },
  { title: 'Phát triển', lines: ['Nguyễn Thanh Triều', 'Ngô Nhật Tuấn', 'Dư Đặng Thanh Ngân', 'Anh Lao đe và chị Gehihi'] },
  { title: 'Nhân vật & mô hình 3D', lines: ['Đội ngũ Tổ 141'] },
  {
    title: 'Mã nguồn mở',
    lines: ['three.js (MIT)', 'Lucide icons (ISC)', 'Font Anton SC & Playpen Sans (SIL OFL)', 'Vite + TypeScript'],
  },
  { title: 'Giấy phép', lines: [`Mã nguồn mở theo giấy phép ${PROJECT.LICENSE}`] },
  { title: 'Cảm ơn', lines: ['Các chiến sĩ công an ngày đêm giữ bình yên phố phường'] },
];
