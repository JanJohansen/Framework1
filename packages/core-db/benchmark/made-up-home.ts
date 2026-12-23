import { queryId, type PlainRecord } from "@f1/protocol";
import type { CoreDb } from "@f1/core-db";

const owners = Array.from({ length: 20 }, (_, index) => `plugin-${index}`);
const typeNames = ["lamp", "sensor", "switch", "thermostat", "speaker"];
const floors = Array.from({ length: 10 }, (_, index) => `floor-${index}`);
const makers = Array.from({ length: 10 }, (_, index) => `maker-${index}`);

export interface MadeUpObject {
  id: string;
  owner: string;
}

/**
 * A home that is far larger than a real one, and the same every time, so that two results can be compared.
 * `fill` puts its objects in a Core DB. The other functions make up what then happens to them.
 *
 * With 100,000 objects, a room has about 100, and a circuit, a type of one plugin, and a floor together
 * with a maker about 1,000 each. The last one is the hardest to find, because both the floor and the maker
 * have 10,000.
 */
export interface MadeUpHome {
  fill(coreDb: CoreDb): Promise<void>;
  someObject(): MadeUpObject;
  newValue(): PlainRecord;
  /** A new room or a new name. Both can be seen in queries. */
  changedObject(): PlainRecord;
  /** The ID of a query like those of a page: a room, a type in a room, or what one plugin has there. */
  usualQuery(): string;
  /** Queries with about a hundredth of all objects as matches. */
  circuitQuery(): string;
  floorAndMakerQuery(): string;
}

export function makeUpHome(size: number): MadeUpHome {
  const random = createRandom();
  const pick = <Item>(items: readonly Item[]) => items[random(items.length)]!;
  const circuits = Array.from({ length: 100 }, (_, index) => `circuit-${index}`);
  const rooms = Array.from({ length: Math.max(20, size / 100) }, (_, index) => `room-${index}`);
  const objects: MadeUpObject[] = [];

  return {
    async fill(coreDb) {
      for (const typeName of typeNames) {
        const outputs = { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: "number@1" } };
        await coreDb.set({ id: `type/${typeName}@1`, from: "plugin-0", data: { type: ["type@1"], definition: { outputs } } });
      }
      for (let index = 0; index < size; index++) {
        const owner = owners[index % owners.length]!;
        const typeName = pick(typeNames);
        const id = `${owner}/${typeName}-${index}`;
        const tags = { room: [pick(rooms)], floor: [pick(floors)], maker: [pick(makers)], circuit: [pick(circuits)] };
        const outputs = { on: { value: random(2) === 1 }, level: { value: random(100) } };
        await coreDb.set({ id, from: owner, data: { type: [`${typeName}@1`, `${owner}.${typeName}@1`], name: `Number ${index}`, tags, outputs } });
        objects.push({ id, owner });
      }
    },
    someObject: () => pick(objects),
    newValue: () => ({ outputs: { level: { value: random(1_000_000) } } }),
    changedObject: () => (random(2) ? { tags: { room: [pick(rooms)] } } : { name: `Number ${random(1_000_000)}` }),
    usualQuery() {
      const room = pick(rooms);
      switch (random(4)) {
        case 0:
          return queryId({ tags: { room } });
        case 1:
          return queryId({ type: pick(typeNames), tags: { room: [room, pick(rooms)] } });
        case 2:
          return queryId({ owner: pick(owners), online: true, tags: { room } });
        default:
          return queryId({ type: `${pick(owners)}.${pick(typeNames)}@1`, tags: { floor: pick(floors) } });
      }
    },
    circuitQuery: () => queryId({ tags: { circuit: pick(circuits) } }),
    floorAndMakerQuery: () => queryId({ tags: { floor: pick(floors), maker: pick(makers) } }),
  };
}

/** Numbers below the limit that look random, but are the same every time. */
function createRandom(): (limit: number) => number {
  let state = 1;
  return (limit) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * limit);
  };
}
