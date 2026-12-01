import { ROAD } from '../config';

/** Chỉ số 3 làn đường: 0 = trái, 1 = giữa, 2 = phải */
export type LaneIndex = 0 | 1 | 2;

/**
 * Hệ thống quy đổi chỉ số làn (0 | 1 | 2) sang tọa độ X trong thế giới 3D.
 * Làn giữa (1) nằm tại x = 0.
 */
export const LaneSystem = {
  MIN_LANE: 0 as LaneIndex,
  MAX_LANE: (ROAD.LANE_COUNT - 1) as LaneIndex,

  laneToX(lane: LaneIndex): number {
    const centerIndex = (ROAD.LANE_COUNT - 1) / 2;
    return (lane - centerIndex) * ROAD.LANE_WIDTH;
  },

  isValidLane(lane: number): lane is LaneIndex {
    return Number.isInteger(lane) && lane >= 0 && lane < ROAD.LANE_COUNT;
  },

  clampLane(lane: number): LaneIndex {
    const clamped = Math.max(0, Math.min(ROAD.LANE_COUNT - 1, Math.round(lane)));
    return clamped as LaneIndex;
  },
} as const;
