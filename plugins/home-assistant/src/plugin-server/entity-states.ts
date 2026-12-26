/** The state of an entity in Home Assistant. */
export interface EntityState {
  /** Always a text, such as `on` or `21.5`. */
  state: string;
  attributes: Record<string, unknown>;
  /** Milliseconds since 1970, when the state last changed. */
  changedAt: number;
  /** Milliseconds since 1970, when the state or an attribute last changed. */
  updatedAt: number;
}

/** What `subscribe_entities` sends: first all entities as added, and then every change. */
interface EntitiesEvent {
  /** Added. */
  a?: Record<string, CompressedState>;
  /** Changed: what is new, and the attributes that are gone. */
  c?: Record<string, { "+"?: Partial<CompressedState>; "-"?: { a?: string[] } }>;
  /** Removed. */
  r?: string[];
}

/** Times are in seconds since 1970. `lu` is left out when it is the same as `lc`. */
export interface CompressedState {
  s: string;
  a?: Record<string, unknown>;
  lc: number;
  lu?: number;
}

/**
 * Keeps the latest state of every entity from the events of `subscribe_entities`, which hold only what is
 * different. `receive` is given each event, and returns the entities that it was about. A removed one has
 * no state.
 */
export interface EntityStates {
  receive(event: unknown): Map<string, EntityState | undefined>;
}

export function createEntityStates(): EntityStates {
  const states = new Map<string, EntityState>();

  return {
    receive(event) {
      const { a: added = {}, c: changed = {}, r: removed = [] } = event as EntitiesEvent;
      const concerned = new Map<string, EntityState | undefined>();
      for (const [entityId, { s, a = {}, lc, lu = lc }] of Object.entries(added)) {
        concerned.set(entityId, { state: s, attributes: a, changedAt: milliseconds(lc), updatedAt: milliseconds(lu) });
      }
      for (const [entityId, change] of Object.entries(changed)) {
        const current = concerned.get(entityId) ?? states.get(entityId);
        if (current) concerned.set(entityId, withChange(current, change["+"] ?? {}, change["-"]?.a ?? []));
      }
      for (const entityId of removed) concerned.set(entityId, undefined);

      for (const [entityId, state] of concerned) {
        if (state) states.set(entityId, state);
        else states.delete(entityId);
      }
      return concerned;
    },
  };
}

function withChange(current: EntityState, { s, a, lc, lu = lc }: Partial<CompressedState>, goneAttributes: string[]): EntityState {
  const attributes = { ...current.attributes, ...a };
  for (const name of goneAttributes) delete attributes[name];
  return {
    state: s ?? current.state,
    attributes,
    changedAt: lc === undefined ? current.changedAt : milliseconds(lc),
    updatedAt: lu === undefined ? current.updatedAt : milliseconds(lu),
  };
}

export function milliseconds(seconds: number): number {
  return Math.round(seconds * 1000);
}
