import type { BuffType, ObstacleType } from '../config';
import type { MoneyKind } from '../entities/Pickup';
import type { GameState } from './StateMachine';

/**
 * Định nghĩa toàn bộ sự kiện nội bộ của game theo kiểu an toàn (typed).
 */
export interface GameEvents {
  'state:change': { from: GameState | null; to: GameState };
  'loop:pause': { paused: boolean };
  'player:crash': { obstacleType: ObstacleType; z: number };
  'score:nearMiss': { obstacleType: ObstacleType; z: number };
  'money:collect': { kind: MoneyKind; amount: number; z: number };
  'buff:collect': { type: BuffType; z: number };
  'buff:shieldBreak': { obstacleType: ObstacleType };
  'buff:duplicateShield': { bonus: number };
  'thief:restStart': { index: number };
  'thief:restEnd': { index: number; burstLane: 0 | 1 | 2 };
  'phase:end': { phase: 1 | 2 | 3; finalGap: number };
}

type EventKey = keyof GameEvents;
type Listener<K extends EventKey> = (payload: GameEvents[K]) => void;

export class EventBus {
  private readonly listeners = new Map<EventKey, Set<Listener<EventKey>>>();

  on<K extends EventKey>(event: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<EventKey>);
    return () => this.off(event, listener);
  }

  once<K extends EventKey>(event: K, listener: Listener<K>): () => void {
    const wrapper: Listener<K> = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };
    return this.on(event, wrapper);
  }

  off<K extends EventKey>(event: K, listener: Listener<K>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as Listener<EventKey>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends EventKey>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of [...set]) {
      (listener as Listener<K>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
