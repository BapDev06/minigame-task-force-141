import type { GameState } from './StateMachine';

/**
 * Định nghĩa toàn bộ sự kiện nội bộ của game theo kiểu an toàn (typed).
 * Các phase sau sẽ mở rộng thêm event gameplay tại đây.
 */
export interface GameEvents {
  'state:change': { from: GameState | null; to: GameState };
  'loop:pause': { paused: boolean };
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
    // Duyệt trên bản sao để listener có thể tự gỡ mình trong lúc emit
    for (const listener of [...set]) {
      (listener as Listener<K>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
