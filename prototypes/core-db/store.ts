// PROTOTYPE. In-memory object store with three ways of finding the live queries that a change affects.

export type Token = string;
export type Query = Token[][]; // every condition must hold; a condition holds if any of its tokens does

export interface LiveObject {
  id: string;
  owner: string;
  type: string[];
  tags: Record<string, string[]>;
  online: boolean;
  states: Record<string, string | boolean>;
}

interface Entry { object: LiveObject; tokens: Set<Token> }
interface OpenQuery { query: Query; matches: Set<string>; listener: (kind: "enter" | "leave" | "change", id: string) => void }

export type Design = "every query" | "by changed token" | "by rarest condition";

export function tokensOf(object: LiveObject): Set<Token> {
  const tokens = new Set<Token>([`id:${object.id}`, `owner:${object.owner}`, `online:${object.online}`]);
  for (const type of object.type) { tokens.add(`type:${type}`); tokens.add(`type:${type.split("@")[0]}`); }
  for (const name in object.tags) for (const value of object.tags[name]) tokens.add(`tag:${name}=${value}`);
  for (const name in object.states) tokens.add(`state:${name}=${object.states[name]}`);
  return tokens;
}

export function matches(query: Query, tokens: Set<Token>): boolean {
  return query.every((condition) => condition.some((token) => tokens.has(token)));
}

export class Store {
  entries = new Map<string, Entry>();
  objectsByToken = new Map<Token, Set<string>>();
  queriesByToken = new Map<Token, Set<OpenQuery>>();
  openQueries = new Set<OpenQuery>();
  queriesChecked = 0;

  constructor(readonly design: Design) {}

  private size(condition: Token[]): number {
    let total = 0;
    for (const token of condition) total += this.objectsByToken.get(token)?.size ?? 0;
    return total;
  }

  private rarest(query: Query): Token[] {
    let best = query[0]!; let bestSize = this.size(best);
    for (const condition of query) { const size = this.size(condition); if (size < bestSize) { best = condition; bestSize = size; } }
    return best;
  }

  find(query: Query): Set<string> {
    const result = new Set<string>();
    for (const token of this.rarest(query)) {
      for (const id of this.objectsByToken.get(token) ?? []) if (matches(query, this.entries.get(id)!.tokens)) result.add(id);
    }
    return result;
  }

  open(query: Query, listener: OpenQuery["listener"]): OpenQuery {
    const open = { query, matches: this.find(query), listener };
    this.openQueries.add(open);
    if (this.design === "every query") return open;
    const conditions = this.design === "by rarest condition" ? [this.rarest(query)] : query;
    for (const condition of conditions) for (const token of condition) {
      let set = this.queriesByToken.get(token);
      if (!set) this.queriesByToken.set(token, (set = new Set()));
      set.add(open);
    }
    return open;
  }

  private link(token: Token, id: string) {
    let set = this.objectsByToken.get(token);
    if (!set) this.objectsByToken.set(token, (set = new Set()));
    set.add(id);
  }

  private unlink(token: Token, id: string) {
    const set = this.objectsByToken.get(token)!;
    set.delete(id);
    if (set.size === 0) this.objectsByToken.delete(token);
  }

  private collect(tokens: Iterable<Token>, into: Set<OpenQuery>) {
    for (const token of tokens) { const queries = this.queriesByToken.get(token); if (queries) for (const query of queries) into.add(query); }
  }

  private check(candidates: Iterable<OpenQuery>, id: string, tokens: Set<Token>, recordChanged: boolean) {
    for (const open of candidates) {
      this.queriesChecked++;
      const before = open.matches.has(id);
      const after = matches(open.query, tokens);
      if (after && !before) { open.matches.add(id); open.listener("enter", id); }
      else if (!after && before) { open.matches.delete(id); open.listener("leave", id); }
      else if (after && recordChanged) open.listener("change", id);
    }
  }

  // Adds or replaces an object, used for announcements and changed tags.
  put(object: LiveObject) {
    const old = this.entries.get(object.id)?.tokens ?? new Set<Token>();
    const tokens = tokensOf(object);
    for (const token of old) if (!tokens.has(token)) this.unlink(token, object.id);
    for (const token of tokens) if (!old.has(token)) this.link(token, object.id);
    this.entries.set(object.id, { object, tokens });
    if (this.design === "every query") return this.check(this.openQueries, object.id, tokens, true);
    const candidates = new Set<OpenQuery>();
    this.collect(old, candidates); this.collect(tokens, candidates);
    this.check(candidates, object.id, tokens, true);
  }

  // Replaces one token: a searchable state got a new value, or the object went online or offline.
  private replace(id: string, removed: Token, added: Token, recordChanged: boolean) {
    const { tokens } = this.entries.get(id)!;
    tokens.delete(removed); tokens.add(added);
    this.unlink(removed, id); this.link(added, id);
    if (this.design === "every query") return this.check(this.openQueries, id, tokens, recordChanged);
    const candidates = new Set<OpenQuery>();
    if (this.design === "by changed token" && !recordChanged) this.collect([removed, added], candidates);
    else { this.collect([removed], candidates); this.collect(tokens, candidates); }
    this.check(candidates, id, tokens, recordChanged);
  }

  setState(id: string, name: string, value: string | boolean) {
    const { object } = this.entries.get(id)!;
    const old = object.states[name];
    if (old === value) return;
    object.states[name] = value;
    this.replace(id, `state:${name}=${old}`, `state:${name}=${value}`, false);
  }

  setOnline(id: string, online: boolean) {
    const { object } = this.entries.get(id)!;
    if (object.online === online) return;
    object.online = online;
    this.replace(id, `online:${!online}`, `online:${online}`, true);
  }
}
