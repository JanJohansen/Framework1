/** How the made-up heat pump and the house around it behave. Nothing here knows F1, so that a day can be worked out in a moment. */

/** What the owner of the house has chosen, and how warm it is. */
export interface HeatPumpState {
  readonly on: boolean;
  readonly mode: "heat" | "cool" | "fan";
  readonly target: number;
  readonly indoor: number;
  /** Whether it heats or cools. */
  readonly running: boolean;
  /** Until when it works as hard as it can, in milliseconds since 1970. */
  readonly boostUntil?: number;
}

/** What is set in its configuration. */
export interface HeatPumpSettings {
  readonly tolerance: number;
  readonly maximumPower: number;
}

const hour = 60 * 60 * 1000;

/** The coldest is at three in the night, and the warmest at three in the afternoon, in UTC. */
export function outdoorAt(ts: number): number {
  return 4 - 4 * Math.cos(((ts / hour - 3) / 24) * 2 * Math.PI);
}

/** How it is at `ts`, when it was as in `state` some milliseconds before. */
export function heatPumpAfter(state: HeatPumpState, settings: HeatPumpSettings, ts: number, milliseconds: number): HeatPumpState {
  const hours = milliseconds / hour;
  const direction = state.mode === "cool" ? -1 : 1;
  const works = state.running ? direction * 2 * share(state, settings, ts) * hours : 0;
  const lost = (state.indoor - outdoorAt(ts)) * 0.04 * hours;
  const indoor = state.indoor + works - lost;
  return { ...state, indoor, running: isRunning({ ...state, indoor }, settings, ts) };
}

/** It starts when the temperature is too far off, and goes on until it is as far on the other side, so that it does not start all the time. */
export function isRunning(state: HeatPumpState, { tolerance }: HeatPumpSettings, ts: number): boolean {
  if (!state.on || state.mode === "fan") return false;
  if (isBoosted(state, ts)) return true;
  const missing = state.mode === "cool" ? state.indoor - state.target : state.target - state.indoor;
  return state.running ? missing > -tolerance : missing > tolerance;
}

/** In watts. A fan alone uses a little. */
export function powerOf(state: HeatPumpState, settings: HeatPumpSettings, ts: number): number {
  if (!state.on) return 0;
  return state.running ? Math.round((settings.maximumPower * share(state, settings, ts)) / 10) * 10 : 40;
}

/** How hard it works, from 0 to 1: harder the farther it has to go. */
function share(state: HeatPumpState, { tolerance }: HeatPumpSettings, ts: number): number {
  if (isBoosted(state, ts)) return 1;
  return Math.min(1, 0.5 + Math.abs(state.target - state.indoor) / (4 * tolerance + 4));
}

function isBoosted({ boostUntil }: HeatPumpState, ts: number): boolean {
  return boostUntil !== undefined && ts < boostUntil;
}
