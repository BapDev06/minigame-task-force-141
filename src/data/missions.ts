/**
 * Nhiệm vụ hằng ngày & thành tựu (chỉnh nội dung / phần thưởng tại đây).
 * `stat` là chỉ số của 1 ván (RunStats); `agg` = 'sum' cộng dồn, 'max' lấy cao nhất.
 */
export type RunStatKey =
  | 'runs'
  | 'distance'
  | 'money'
  | 'dodges'
  | 'truckSurfs'
  | 'buffs'
  | 'csgt'
  | 'wins'
  | 'threeStars'
  | 'loop'
  | 'revives'
  | 'nearMisses'
  | 'score'
  | 'cscd'
  | 'vacuum'
  | 'expBuffs'
  | 'badges'
  | 'dayRuns'
  | 'endlessDist';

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
  { id: 'd_near', text: 'Lách sát {n} lần', stat: 'nearMisses', agg: 'sum', target: 20, reward: 250_000 },
  { id: 'd_score', text: 'Đạt {n} điểm trong 1 ván', stat: 'score', agg: 'max', target: 5_000, reward: 300_000 },
  { id: 'd_cscd', text: 'Nhặt khiên CSCĐ {n} lần', stat: 'cscd', agg: 'sum', target: 3, reward: 200_000 },
  { id: 'd_vacuum', text: 'Bật máy hút bụi {n} lần', stat: 'vacuum', agg: 'sum', target: 2, reward: 200_000 },
  { id: 'd_exp', text: 'Ăn x2 EXP {n} lần (Endless)', stat: 'expBuffs', agg: 'sum', target: 2, reward: 300_000 },
  { id: 'd_day', text: 'Chơi {n} ván ban ngày', stat: 'dayRuns', agg: 'sum', target: 2, reward: 150_000 },
  { id: 'd_endless', text: 'Chạy {n} m trong 1 ván Endless', stat: 'endlessDist', agg: 'max', target: 3_000, reward: 350_000 },
  { id: 'd_badge', text: 'Nhặt {n} huy hiệu OU (Thường)', stat: 'badges', agg: 'sum', target: 3, reward: 300_000 },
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
  { id: 'a_runs_50', text: 'Xuất kích {n} ván', stat: 'runs', agg: 'sum', target: 50, reward: 1_000_000 },
  { id: 'a_near_200', text: 'Lách sát {n} lần', stat: 'nearMisses', agg: 'sum', target: 200, reward: 1_000_000 },
  { id: 'a_score_20k', text: 'Đạt {n} điểm trong 1 ván', stat: 'score', agg: 'max', target: 20_000, reward: 2_000_000 },
  { id: 'a_buff_100', text: 'Nhặt {n} buff', stat: 'buffs', agg: 'sum', target: 100, reward: 1_500_000 },
  { id: 'a_exp_20', text: 'Ăn x2 EXP {n} lần', stat: 'expBuffs', agg: 'sum', target: 20, reward: 1_500_000 },
  { id: 'a_badges_5', text: 'Gom đủ {n} huy hiệu OU trong 1 ván', stat: 'badges', agg: 'max', target: 5, reward: 2_000_000 },
  { id: 'a_endless_10k', text: 'Chạy {n} m trong 1 ván Endless', stat: 'endlessDist', agg: 'max', target: 10_000, reward: 3_000_000 },
  { id: 'a_revive_10', text: 'Hồi sinh {n} lần', stat: 'revives', agg: 'sum', target: 10, reward: 800_000 },
];
