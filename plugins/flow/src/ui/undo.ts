/** The steps that a user can go back and forth between. `State` is never changed, only replaced. */
export interface Undo<State> {
  readonly current: State;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * Notes a new state. Changes that follow quickly after each other with the same `group` are one step, such as the letters of a name or a node that is
   * moved with the arrow keys.
   */
  change(next: State, group?: string, now?: number): void;
  undo(): void;
  redo(): void;
  /** Begins again with this state, such as when somebody else has changed it. */
  reset(state: State): void;
}

/** In milliseconds. Later than this, a change is a step of its own. */
const samePause = 1000;
/** So that a long day does not fill the memory. */
const mostSteps = 200;

export function createUndo<State>(first: State): Undo<State> {
  let past: State[] = [];
  let future: State[] = [];
  let current = first;
  let last: { group: string; at: number } | undefined;

  return {
    get current() {
      return current;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    change(next, group, now = Date.now()) {
      if (next === current) return;
      const isSameStep = group !== undefined && last?.group === group && now - last.at < samePause;
      if (!isSameStep) past = [...past, current].slice(-mostSteps);
      future = [];
      current = next;
      last = group === undefined ? undefined : { group, at: now };
    },
    undo() {
      if (past.length === 0) return;
      future = [current, ...future];
      current = past.at(-1)!;
      past = past.slice(0, -1);
      last = undefined;
    },
    redo() {
      if (future.length === 0) return;
      past = [...past, current];
      [current, ...future] = future as [State, ...State[]];
      last = undefined;
    },
    reset(state) {
      past = [];
      future = [];
      current = state;
      last = undefined;
    },
  };
}
