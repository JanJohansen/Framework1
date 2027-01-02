import { onScopeDispose, ref, type Ref } from "vue";
import { endingAt, showing, type TimeWindow } from "./time-window.ts";

/** The period that a time line shows, for a component. It moves along with the time until somebody goes back, and begins with the last five minutes. */
export interface MovingPeriod {
  readonly now: Readonly<Ref<number>>;
  readonly period: Readonly<Ref<TimeWindow>>;
  /** Whether it moves along. */
  readonly follows: Readonly<Ref<boolean>>;
  /** Somebody has moved or zoomed it. */
  move(next: TimeWindow): void;
  /** Moves along again. */
  follow(): void;
  /** Stands still where a moment can be seen. */
  show(moment: number): void;
  /** Stands still where what ended last is at the right. */
  showEnd(moment: number): void;
}

export function useMovingPeriod(): MovingPeriod {
  const now = ref(Date.now());
  const period = ref<TimeWindow>(endingAt({ from: 0, to: 5 * 60_000 }, now.value));
  const follows = ref(true);
  const timer = setInterval(() => {
    now.value = Date.now();
    if (follows.value) period.value = endingAt(period.value, now.value);
  }, 1000);
  onScopeDispose(() => clearInterval(timer));
  return {
    now, period, follows,
    move(next) {
      period.value = next;
      follows.value = now.value >= next.from && next.to > now.value && follows.value && next.to - now.value < (next.to - next.from) * 0.1;
    },
    follow() {
      follows.value = true;
      now.value = Date.now();
      period.value = endingAt(period.value, now.value);
    },
    show(moment) {
      follows.value = false;
      period.value = showing(period.value, moment);
    },
    showEnd(moment) {
      follows.value = false;
      period.value = endingAt(period.value, moment);
    },
  };
}
