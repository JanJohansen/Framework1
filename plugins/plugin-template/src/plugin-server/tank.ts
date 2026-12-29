/** How the made-up tank behaves. Nothing here knows F1, so that a day can be worked out in a moment, and tested without F1. */

/** What has been chosen, and how full the tank is. */
export interface TankState {
  readonly on: boolean;
  readonly mode: "fill" | "empty" | "stir";
  /** How hard it stirs, from 1 to 5. */
  readonly stirring: number;
  /** In per cent, as `level`. */
  readonly target: number;
  readonly level: number;
  /** Whether the pump fills or empties the tank. */
  readonly running: boolean;
  /** Until when the pump works as hard as it can, in milliseconds since 1970. */
  readonly boostUntil?: number;
}

/** What is set in its configuration. */
export interface TankSettings {
  readonly tolerance: number;
  readonly maximumPower: number;
}

const hour = 60 * 60 * 1000;

/** How much is taken from the tank, in per cent of the tank for each hour. The least is at three in the night, and the most at three in the afternoon, in UTC. */
export function usageAt(ts: number): number {
  return 3.5 - 2.5 * Math.cos(((ts / hour - 3) / 24) * 2 * Math.PI);
}

/** How it is at `ts`, when it was as in `state` some milliseconds before. */
export function tankAfter(state: TankState, settings: TankSettings, ts: number, milliseconds: number): TankState {
  const hours = milliseconds / hour;
  const direction = state.mode === "empty" ? -1 : 1;
  const pumped = state.running ? direction * 24 * share(state, settings, ts) * hours : 0;
  const level = Math.max(0, Math.min(100, state.level + pumped - usageAt(ts) * hours));
  return { ...state, level, running: isRunning({ ...state, level }, settings, ts) };
}

/** It starts when the level is too far off, and goes on until it is as far on the other side, so that it does not start all the time. */
export function isRunning(state: TankState, { tolerance }: TankSettings, ts: number): boolean {
  if (!state.on || state.mode === "stir") return false;
  if (isBoosted(state, ts)) return true;
  const missing = state.mode === "empty" ? state.level - state.target : state.target - state.level;
  return state.running ? missing > -tolerance : missing > tolerance;
}

/** In watts. Stirring alone uses a little, and more the harder it is. */
export function powerOf(state: TankState, settings: TankSettings, ts: number): number {
  if (!state.on) return 0;
  return state.running ? Math.round((settings.maximumPower * share(state, settings, ts)) / 10) * 10 : 10 + state.stirring * 10;
}

/** How hard it works, from 0 to 1: harder the farther it has to go. */
function share(state: TankState, { tolerance }: TankSettings, ts: number): number {
  if (isBoosted(state, ts)) return 1;
  return Math.min(1, 0.5 + Math.abs(state.target - state.level) / (4 * tolerance + 4));
}

function isBoosted({ boostUntil }: TankState, ts: number): boolean {
  return boostUntil !== undefined && ts < boostUntil;
}
