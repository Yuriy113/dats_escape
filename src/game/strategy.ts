import type { Action, GameState } from "../api/types.js";

export interface StrategyContext {
  signal: AbortSignal;
}

export interface Strategy {
  readonly name: string;
  decide(state: GameState, context: StrategyContext): Action | Promise<Action>;
}

export class NoopStrategy implements Strategy {
  readonly name = "noop";

  decide(): Action {
    return {};
  }
}

export class RandomStrategy implements Strategy {
  readonly name = "random";

  decide(state: GameState): Action {
    const axis = (): number => Math.floor(Math.random() * 3) - 1;
    return { tick: state.tick, direction: [axis(), axis(), axis()] };
  }
}
