// Ánh xạ trạng thái gameplay → tên clip trong các model cáo (fox_*.glb, 20 clip chung)
export type AnimStateKey =
  | 'ride_idle'
  | 'ride_lean_left'
  | 'ride_lean_right'
  | 'ride_jump_start'
  | 'ride_jump_air'
  | 'ride_jump_land'
  | 'ride_duck_enter'
  | 'ride_duck_loop'
  | 'ride_duck_exit'
  | 'ride_boost'
  | 'ride_hit_react'
  | 'shield_block'
  | 'ride_crash'
  | 'ride_ram'
  | 'wobble_hit'
  | 'rest_pant'
  | 'rest_startle'
  | 'throw_back'
  | 'shoot_back'
  | 'ride_look_back'
  | 'direct_traffic'
  | 'whistle_push'
  | 'stand_idle'
  | 'walk'
  | 'run'
  | 'cheer'
  | 'offer'
  | 'call'
  | 'wave';

/**
 * Clip có sẵn: Call, Cheer, FacePlant, Idle, Jog, Jump, JumpLeft, JumpRight, JumpUp, Offer,
 * Ride, RideLeft, RideRight, Roll, Run, Stumble, TailWag, Walk, Wave, Whistle.
 * Khi đang trên xe chỉ dùng các clip Ride* (xe tự nhảy/drift bằng code), tránh tư thế đứng.
 */
export const ANIM_FALLBACK_MAP: Record<AnimStateKey, string> = {
  ride_idle: 'Ride',
  ride_lean_left: 'RideLeft',
  ride_lean_right: 'RideRight',
  ride_jump_start: 'Ride',
  ride_jump_air: 'Ride',
  ride_jump_land: 'Ride',
  ride_duck_enter: 'Ride',
  ride_duck_loop: 'Ride',
  ride_duck_exit: 'Ride',
  ride_boost: 'Ride',
  ride_hit_react: 'Stumble',
  shield_block: 'Stumble',
  ride_crash: 'FacePlant',
  ride_ram: 'Ride',
  wobble_hit: 'RideLeft',
  rest_pant: 'Ride',
  rest_startle: 'RideRight',
  throw_back: 'RideRight',
  shoot_back: 'RideRight',
  ride_look_back: 'RideLeft',
  direct_traffic: 'Whistle',
  whistle_push: 'Whistle',
  stand_idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  cheer: 'Cheer',
  offer: 'Offer',
  call: 'Call',
  wave: 'Wave',
};
