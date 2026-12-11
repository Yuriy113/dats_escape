import type { Strategy } from "./strategy.js";
import { NoopStrategy, RandomStrategy } from "./strategy.js";

export type StrategyFactory = () => Strategy;

const registry = new Map<string, StrategyFactory>();

export function registerStrategy(name: string, factory: StrategyFactory): void {
  registry.set(name, factory);
}

export function createStrategy(name: string): Strategy {
  const factory = registry.get(name);
  if (!factory) {
    throw new Error(
      `Стратегия "${name}" не зарегистрирована. Доступные: ${listStrategies().join(", ")}`,
    );
  }
  return factory();
}

export function listStrategies(): string[] {
  return [...registry.keys()].sort();
}

registerStrategy("noop", () => new NoopStrategy());
registerStrategy("random", () => new RandomStrategy());
