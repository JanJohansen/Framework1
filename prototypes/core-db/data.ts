import type { LiveObject, Query } from "./store";

let seed = 1;
export function random(limit: number): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * limit);
}
export const resetRandom = () => { seed = 1; };

const kinds = ["lamp", "sensor", "switch", "thermostat", "speaker"];
const modes = ["idle", "running", "failed", "waiting"];

export function makeObject(index: number, total: number): LiveObject {
  const owner = `plugin-${index % 20}`;
  const kind = kinds[random(kinds.length)]!;
  return {
    id: `${owner}/${kind}-${index}`, owner,
    type: ["device@1", `${kind}@1`, `${owner}.${kind}@1`],
    tags: { room: [`room-${random(Math.max(20, total / 100))}`], floor: [`floor-${random(10)}`] },
    online: true,
    states: { on: random(2) === 1, mode: modes[random(4)]! },
  };
}

const kind = () => kinds[random(kinds.length)]!;

// A normal mix: pages that show a room, a type, one object, or something that is on.
export function mixedQuery(total: number): Query {
  const room = () => `tag:room=room-${random(Math.max(20, total / 100))}`;
  switch (random(5)) {
    case 0: return [[room()]];
    case 1: return [[`type:${kind()}@1`], [room(), room()]];
    case 2: return [[`type:${kind()}`], [room()], ["state:on=true"]];
    case 3: { const index = random(total); return [["owner:plugin-" + (index % 20)], [`tag:floor=floor-${random(10)}`], ["state:mode=failed"]]; }
    default: return [[`type:plugin-${random(20)}.${kind()}@1`], ["online:true"], [room()]];
  }
}

// The hard case: every query depends on the same state that changes all the time.
export function sameStateQuery(total: number): Query {
  return [["type:lamp"], [`tag:room=room-${random(Math.max(20, total / 100))}`], ["state:on=true"]];
}
