/**
 * Nhiệm vụ hằng ngày & thành tựu (chỉnh nội dung / phần thưởng tại đây).
 * `stat` là chỉ số của 1 ván (RunStats); `agg` = 'sum' cộng dồn, 'max' lấy cao nhất.
 */
export type RunStatKey = 'runs' | 'distance' | 'money' | 'dodges' | 'truckSurfs' | 'buffs' | 'csgt' | 'wins' | 'threeStars' | 'loop' | 'revives';

export interface MissionDef {
  id: string;
  /** {n} được thay bằng mục tiêu */
  text: string;
  stat: RunStatKey;
  agg: 'sum' | 'max';
  target: number;
  reward: number;
}

/** Kho nhiệm vụ hằng ngày: mỗi ngày chọn ngẫu nhiên 3 nhiệm vụ (cố định theo ngày) */
export const DAILY_POOL: readonly MissionDef[] = [
  { id: 'd_play', text: 'Xuất kích {n} ván', stat: 'runs', agg: 'sum', target: 3, reward: 150_000 },
  { id: 'd_dist', text: 'Truy đuổi tổng {n} m', stat: 'distance', agg: 'sum', target: 4_000, reward: 250_000 },
  { id: 'd_money', text: 'Thu hồi {n}đ tiền rơi', stat: 'money', agg: 'sum', target: 1_500_000, reward: 300_000 },
  { id: 'd_dodge', text: 'Né {n} đồ cướp ném', stat: 'dodges', agg: 'sum', target: 15, reward: 250_000 },
  { id: 'd_truck', text: 'Lướt nóc xe tải {n} lần', stat: 'truckSurfs', agg: 'sum', target: 5, reward: 300_000 },
  { id: 'd_buff', text: 'Nhặt {n} buff', stat: 'buffs', agg: 'sum', target: 6, reward: 200_000 },
  { id: 'd_csgt', text: 'Gọi CSGT dọn đường {n} lần', stat: 'csgt', agg: 'sum', target: 2, reward: 200_000 },
  { id: 'd_catch', text: 'Bắt gọn cướp {n} lần (Thường)', stat: 'wins', agg: 'sum', target: 1, reward: 500_000 },
  { id: 'd_loop', text: 'Đạt vòng {n} ở Endless', stat: 'loop', agg: 'max', target: 3, reward: 400_000 },
];

export const DAILY_COUNT = 3;

/** Thành tựu vĩnh viễn (tích lũy qua mọi ván) */
export const ACHIEVEMENTS: readonly MissionDef[] = [
  { id: 'a_first_catch', text: 'Bắt gọn tên cướp đầu tiên', stat: 'wins', agg: 'sum', target: 1, reward: 500_000 },
  { id: 'a_catch_10', text: 'Bắt gọn {n} tên cướp', stat: 'wins', agg: 'sum', target: 10, reward: 2_000_000 },
  { id: 'a_three_star', text: 'Bắt gọn đạt 3 sao', stat: 'threeStars', agg: 'sum', target: 1, reward: 1_000_000 },
  { id: 'a_dist_10k', text: 'Truy đuổi tổng {n} m', stat: 'distance', agg: 'sum', target: 10_000, reward: 500_000 },
  { id: 'a_dist_100k', text: 'Truy đuổi tổng {n} m', stat: 'distance', agg: 'sum', target: 100_000, reward: 3_000_000 },
  { id: 'a_money_10m', text: 'Thu hồi tổng {n}đ', stat: 'money', agg: 'sum', target: 10_000_000, reward: 1_000_000 },
  { id: 'a_dodge_100', text: 'Né {n} đồ cướp ném', stat: 'dodges', agg: 'sum', target: 100, reward: 1_000_000 },
  { id: 'a_truck_50', text: 'Lướt nóc xe tải {n} lần', stat: 'truckSurfs', agg: 'sum', target: 50, reward: 1_000_000 },
  { id: 'a_csgt_10', text: 'Gọi CSGT dọn đường {n} lần', stat: 'csgt', agg: 'sum', target: 10, reward: 500_000 },
  { id: 'a_loop_5', text: 'Đạt vòng {n} ở Endless', stat: 'loop', agg: 'max', target: 5, reward: 1_500_000 },
  { id: 'a_loop_10', text: 'Đạt vòng {n} ở Endless', stat: 'loop', agg: 'max', target: 10, reward: 5_000_000 },
];
