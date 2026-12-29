/** What is asked of a lamp. A part that is missing is left to the lamp. */
export interface WantedOfLamp {
  on?: boolean;
  /** From 0 to 255, as Home Assistant has it. 0 turns the lamp off, and anything else turns it on. */
  brightness?: number;
  /** The colour or the colour temperature, as Home Assistant has it. A lamp shows only one of them, and Home Assistant refuses both. */
  color?: { rgb_color: number[] } | { color_temp_kelvin: number };
}

/** In milliseconds. What people hear or see within this time is at the same time for them, as the owner decided. */
const collectingTime = 10;

/** What is to be one command, and those who have asked for something in it. */
interface Collected {
  wanted: WantedOfLamp;
  askedBy: PromiseWithResolvers<void>[];
}

/**
 * Makes one command of what is asked of a lamp at the same time, such as on and brightness. Some lamps cannot follow two commands that come right after each
 * other: they turn on with the brightness that they had last, and end with that one. `createLampCommands` is given what sends a command, and there is one for
 * each lamp.
 *
 * The first thing that is asked begins a short time, and all that is asked within it is one command. The lamp gets one command at a time. What is ready
 * while Home Assistant works is put together for the next one.
 */
export interface LampCommands {
  /** Finished when Home Assistant has carried out the command that it became a part of, and fails when that was refused. */
  ask(wanted: WantedOfLamp): Promise<void>;
}

/** `transition` gives the time that the lamp is to take now, in seconds, if anybody has chosen one. */
export function createLampCommands(send: (service: string, data?: Readonly<Record<string, unknown>>) => Promise<void>, transition: () => number | undefined): LampCommands {
  let collecting: Collected | undefined;
  /** What is ready, but has to wait for the command before it. */
  let ready: Collected | undefined;
  let isSending = false;

  function finishCollecting() {
    const { wanted, askedBy } = collecting!;
    collecting = undefined;
    ready = ready ? { wanted: withLater(ready.wanted, wanted), askedBy: [...ready.askedBy, ...askedBy] } : { wanted, askedBy };
    if (!isSending) void sendReady();
  }

  async function sendReady() {
    isSending = true;
    while (ready) {
      const { wanted, askedBy } = ready;
      ready = undefined;
      try {
        await send(...commandFor(wanted, transition()));
        for (const { resolve } of askedBy) resolve();
      } catch (error) {
        for (const { reject } of askedBy) reject(error);
      }
    }
    isSending = false;
  }

  return {
    ask(wanted) {
      if (!collecting) {
        collecting = { wanted: {}, askedBy: [] };
        setTimeout(finishCollecting, collectingTime);
      }
      Object.assign(collecting.wanted, wanted);
      const asked = Promise.withResolvers<void>();
      collecting.askedBy.push(asked);
      return asked.promise;
    },
  };
}

/** What is wanted after something was asked later, and not at the same time. The later one then decides whether the lamp is on. */
function withLater(earlier: WantedOfLamp, later: WantedOfLamp): WantedOfLamp {
  const wanted = { ...earlier, ...later };
  if (later.on === undefined) delete wanted.on;
  if (later.on === true && later.brightness === undefined && earlier.brightness === 0) delete wanted.brightness;
  return wanted;
}

/** Off wins over everything else. A brightness or a colour turns the lamp on by itself. */
function commandFor({ on, brightness, color }: WantedOfLamp, transition: number | undefined): [service: string, data?: Record<string, unknown>] {
  const data = { ...(on !== false && { ...(brightness !== undefined && { brightness }), ...color }), ...(transition !== undefined && { transition }) };
  return [on === false ? "light.turn_off" : "light.turn_on", Object.keys(data).length > 0 ? data : undefined];
}
