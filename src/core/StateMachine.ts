import type { EventBus } from './EventBus';

export type GameState =
  | 'Boot'
  | 'Menu'
  | 'Playing'
  | 'Paused'
  | 'Cutscene'
  | 'GameOver'
  | 'Win';

export interface StateHooks {
  onEnter?: (from: GameState | null) => void;
  onExit?: (to: GameState) => void;
}

export class StateMachine {
  private _current: GameState;
  private _previous: GameState | null = null;
  private readonly hooks = new Map<GameState, StateHooks>();
  private readonly events?: EventBus;

  constructor(initialState: GameState = 'Boot', events?: EventBus) {
    this._current = initialState;
    this.events = events;
  }

  get current(): GameState {
    return this._current;
  }

  get previous(): GameState | null {
    return this._previous;
  }

  register(state: GameState, hooks: StateHooks): void {
    this.hooks.set(state, hooks);
  }

  is(state: GameState): boolean {
    return this._current === state;
  }

  transition(next: GameState): boolean {
    if (next === this._current) {
      return false;
    }

    const from = this._current;
    this.hooks.get(from)?.onExit?.(next);

    this._previous = from;
    this._current = next;

    this.hooks.get(next)?.onEnter?.(from);
    this.events?.emit('state:change', { from, to: next });
    return true;
  }
}
