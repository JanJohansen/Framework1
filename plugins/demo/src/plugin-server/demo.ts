import { F1Error, type Client } from "@f1/sdk";
import { climate, device, pushButton, switchable } from "@home/sdk";
import { doorbell, heatPump } from "../types/index.ts";
import { heatPumpAfter, isRunning, outdoorAt, powerOf, type HeatPumpSettings, type HeatPumpState } from "./heat-pump.ts";

const minute = 60 * 1000;
const day = 24 * 60 * minute;

/** The times that a test needs to be shorter. In milliseconds. */
export interface DemoTimes {
  /** How often the heat pump looks at the temperature. */
  readonly step: number;
  /** How long the doorbell rings. */
  readonly ring: number;
}

/** What is running. `stop` ends the timers, and the objects go offline when the client is closed. */
export interface Demo {
  stop(): void;
}

/**
 * Announces the made-up objects, and lets them live. The first time, a day of history is made up too, so that there is something to see. It is
 * finished when the objects are there.
 */
export async function startDemo(f1: Client, { step = 10_000, ring = 3000 }: Partial<DemoTimes> = {}): Promise<Demo> {
  const stopHeatPump = await startHeatPump(f1, step);
  const stopDoorbell = await startDoorbell(f1, ring);
  return {
    stop() {
      stopHeatPump();
      stopDoorbell();
    },
  };
}

/** An object that has never been there has no history. After any other error, nobody knows, and a day must not be made up on top of a real one. */
async function hasHistory(f1: Client, address: string): Promise<boolean> {
  const history = await f1.get(address, { history: { from: Date.now() - day } }).catch((error) => {
    if (error instanceof F1Error && error.code === "not-found") return undefined;
    throw error;
  });
  return (history?.entries.length ?? 0) > 0;
}

async function startHeatPump(f1: Client, step: number): Promise<() => void> {
  const isFirstTime = !(await hasHistory(f1, `${f1.name}/heat-pump:outputs.indoor`));
  let lastStep = isFirstTime ? Date.now() - day : Date.now();
  let settings: HeatPumpSettings = { tolerance: 0.5, maximumPower: 2000 };
  let state: HeatPumpState = { on: true, mode: "heat", target: 21, indoor: 20.8, running: false };

  /** All that is measured, as it was at the time. */
  const measured = (ts: number) => ({
    on: { value: state.on, ts },
    target: { value: state.target, ts },
    mode: { value: state.mode, ts },
    indoor: { value: Math.round(state.indoor * 10) / 10, ts },
    outdoor: { value: Math.round(outdoorAt(ts) * 10) / 10, ts },
    running: { value: state.running, ts },
    power: { value: powerOf(state, settings, ts), ts },
  });

  const object = f1.announce("heat-pump", {
    type: [heatPump, switchable, climate, device],
    name: "Made-up heat pump",
    description: "Shows how a plugin can decide what its objects look like. It has two looks",
    tags: { room: ["Living room"], floor: ["Ground floor"] },
    outputs: { ...measured(lastStep), serviceCode: { value: "7F-03-A1" } },
    onInput: {
      on: (on) => change({ on }),
      target: (target) => change({ target }),
      mode(mode) {
        // Whoever has asked sees the text next to the input.
        if (Date.now() < (state.boostUntil ?? 0)) throw new Error("The mode cannot be changed until it is no longer at full power");
        change({ mode });
      },
    },
    onCall: {
      boost({ minutes }) {
        if (!state.on) throw new Error("It is turned off");
        change({ boostUntil: Date.now() + minutes * minute });
        return `Full power for ${minutes} minutes`;
      },
    },
    onConfig(config) {
      settings = config;
      change({});
    },
  });

  function goOnTo(ts: number) {
    state = heatPumpAfter(state, settings, ts, ts - lastStep);
    lastStep = ts;
    object.patch({ outputs: measured(ts) });
  }

  /** What somebody asks for counts at once, and not only at the next step. */
  function change(changes: Partial<HeatPumpState>) {
    const ts = Date.now();
    state = { ...state, ...changes };
    state = { ...state, running: isRunning(state, settings, ts) };
    object.patch({ outputs: measured(ts) });
  }

  for (let ts = lastStep + 10 * minute; ts < Date.now(); ts += 10 * minute) goOnTo(ts);
  const timer = setInterval(() => goOnTo(Date.now()), step);
  return () => clearInterval(timer);
}

async function startDoorbell(f1: Client, ring: number): Promise<() => void> {
  let isFirstTime = !(await hasHistory(f1, `${f1.name}/doorbell:outputs.pressed`));
  let settings = { greeting: "Somebody is at the door", quiet: false };
  let silence: Timer | undefined;

  const object = f1.announce("doorbell", {
    type: [doorbell, pushButton, device],
    name: "Made-up doorbell",
    description: "Shows how a plugin can add something of its own, and be told about its configuration",
    tags: { room: ["Hall"], floor: ["Ground floor"] },
    outputs: { ringing: { value: false } },
    whileNeeded: {
      // F1 records the event from now on. Before that, nobody would get what happened earlier.
      pressed() {
        if (isFirstTime) for (const hoursAgo of [21, 9.5, 9.4, 3]) object.emitAt(Date.now() - hoursAgo * 60 * minute, "pressed", settings.greeting);
        isFirstTime = false;
        return () => {};
      },
    },
    onCall: {
      press() {
        object.emit("pressed", settings.greeting);
        if (settings.quiet) return;
        object.patch({ outputs: { ringing: { value: true } } });
        clearTimeout(silence);
        silence = setTimeout(stopRinging, ring);
      },
    },
    onConfig({ greeting, quiet }) {
      // The one who has set it sees the text in the Explorer, and the last greeting that was fine goes on being used.
      if (greeting.trim() === "") throw new Error("The greeting is empty, so it has nothing to say");
      settings = { greeting, quiet };
      if (quiet) stopRinging();
    },
  });

  function stopRinging() {
    clearTimeout(silence);
    object.patch({ outputs: { ringing: { value: false } } });
  }

  return () => clearTimeout(silence);
}
