import type { Database } from "bun:sqlite";
import { isRecord } from "@f1/protocol";

/** Plugins that have got another name: the one that they had, and the one that they have now, such as `{ robots: "machines" }`. */
export type RenamedOwners = Readonly<Record<string, string>>;

/** Gives a text the new name when it is an ID, an address or a type of a renamed owner, and otherwise as it is. A name in the middle of a text, such as in a script, is left alone. */
function textWith(renamed: RenamedOwners): (text: string) => string {
  const names = Object.keys(renamed);
  if (names.length === 0) return (text) => text;
  const name = `(${names.join("|")})`;
  const forms = [`^()${name}(?=/[^/\\s])`, `^((?:type|value-type)/)${name}(?=\\.)`, `^()${name}(?=\\.[a-z0-9-]+@\\d+$)`, `^((?:plugin|client)/)${name}(?=$|:)`].map((form) => new RegExp(form));
  return (text) => {
    for (const form of forms) if (form.test(text)) return text.replace(form, (_, before: string, old: string) => before + renamed[old]!);
    return text;
  };
}

/**
 * Gives everything in the file of saved data that belongs to a renamed owner its new name, and what mentions it too, so that the owner finds what it has saved
 * when it connects with the new name. All of it is changed or nothing, and nothing the next time. A copy from before is changed when it is opened.
 */
export function renameOwners(database: Database, renamed: RenamedOwners): void {
  if (Object.keys(renamed).length === 0) return;
  const withName = textWith(renamed);
  const nameOf = (name: unknown) => (typeof name === "string" && Object.hasOwn(renamed, name) ? renamed[name] : name);

  function changed(data: unknown): unknown {
    if (typeof data === "string") return withName(data);
    if (Array.isArray(data)) return data.map(changed);
    if (!isRecord(data)) return data;
    return Object.fromEntries(Object.entries(data).map(([key, value]) => [withName(key), changed(value)]));
  }

  /** What the plugins are called is only a name there, and not an ID. */
  function changedPlugins(data: unknown): unknown {
    if (!isRecord(data)) return data;
    const names = (list: unknown) => (Array.isArray(list) ? [...new Set(list.map(nameOf))] : list);
    const instances = Array.isArray(data.instances) && { instances: data.instances.map((instance) => ({ ...instance, name: nameOf(instance.name), plugin: nameOf(instance.plugin) })) };
    return { ...data, used: names(data.used), removed: names(data.removed), ...instances };
  }

  function rewrite(table: string, key: string, change: (data: unknown, key: string) => unknown) {
    // What was saved with the old name is the latest, if an earlier F1 has run in between.
    const write = database.query(`UPDATE OR REPLACE ${table} SET ${key} = ?, data = ? WHERE ${key} = ?`);
    for (const { id, data } of database.query<{ id: string; data: string }, []>(`SELECT ${key} AS id, data FROM ${table}`).all()) {
      const [nextId, next] = [withName(id), JSON.stringify(change(JSON.parse(data), id))];
      if (nextId !== id || next !== data) write.run(nextId, next, id);
    }
  }

  database.transaction(() => {
    rewrite("objects", "id", (object) => {
      const next = changed(object);
      return isRecord(next) ? { ...next, owner: nameOf(next.owner) } : next;
    });
    for (const table of ["configs", "user_tags", "recordings"]) rewrite(table, "id", changed);
    rewrite("private", "name", (data, name) => (name === "plugins" ? changedPlugins(data) : changed(data)));
  })();
}

/** The same for the file with the history, where each output is found by its address. */
export function renameInHistory(database: Database, renamed: RenamedOwners): void {
  for (const [old, name] of Object.entries(renamed)) {
    database.query("UPDATE OR IGNORE series SET address = ?1 || substr(address, length(?2) + 1) WHERE substr(address, 1, length(?2) + 1) = ?2 || '/'").run(name, old);
  }
}
