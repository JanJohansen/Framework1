import { isDiskFull, type CoreDb } from "@f1/core-db";
import { F1Error, isForRole, isHigher, severityOf, notificationSeverities, notificationSourceConfig, ownerOf, roles, type LoggedNotification, type LiveObject, type NotificationGiven } from "@f1/protocol";
import type { Hub } from "./hub.ts";
import { logProblem } from "./log-problem.ts";
import { callsOn, definitionOf, type AskedBy, type OwnCalls, type WriteNow } from "./own-calls.ts";

const notificationsId = "f1/notifications";
/** Where they are saved. The log is apart, since it is long and changes seldom. */
const savedCurrent = "notifications";
const savedLog = "earlier-notifications";

/** In milliseconds. */
const keptFor = 90 * 24 * 60 * 60_000;
const mostLogged = 2000;
/** How many of one source can be current, so that a sender with a mistake cannot fill every page. */
const mostOfSource = 100;

/** One that is current. `sent` is what the sender said, since an administrator can change the severity and who gets it at any time. */
interface Current {
  readonly id: string;
  readonly source: string;
  readonly sourceName: string;
  readonly sent: NotificationGiven;
  readonly startedAt: number;
  readonly endedAt?: number;
  readonly level: string;
  readonly to: readonly string[];
}
/** `key` is there while its cause can come to an end, so that it is known which one it is. */
type Logged = LoggedNotification & { readonly key?: string };

/** What an administrator has chosen for a source. */
interface Choices {
  readonly enabled?: boolean;
  readonly level?: string;
  readonly to?: string;
}

/** A source of F1 itself. */
export interface OwnSource {
  /** Shows a notification for each of these cases, and ends those that are not among them any more. */
  now(cases: readonly (NotificationGiven & { readonly key: string })[]): void;
}

/**
 * Keeps the current notifications and the notification log. Each notification that is current is an object, such as `f1/notification-17`, and clients show, end and close them with the calls of
 * `f1/notifications`. `startNotifications` makes the objects again that were current when F1 was stopped. F1 itself uses `ownSource`.
 *
 * They are shown also while the disk is full. What could not be saved is then saved the next time that `now` of a source is called and there is space, which the watch of the disk does
 * every few seconds. See docs/design/notifications.md.
 */
export interface Notifications {
  /** Announces an object that an administrator can configure, as other senders have. */
  ownSource(name: string, about: { name: string; description: string }): Promise<OwnSource>;
}

const text = "string@1";
/** An ID, a key or a place. They are limited, as the texts are, so that what is kept in memory has a limit too. */
const reference = { type: text, maxLength: 1000 };
const showArguments = {
  source: { valueType: reference, description: "The ID of the source, which the caller must own" },
  key: { valueType: reference, optional: true, description: "Identifies the notification within its source while its cause lasts. The same key changes the notification. Without one, it stays until somebody closes it" },
  title: { valueType: { type: text, maxLength: 200 } },
  text: { valueType: { type: text, maxLength: 2000 }, optional: true },
  level: { valueType: { type: "enum@1", choices: notificationSeverities.map(({ value, name }) => ({ value, name })) }, optional: true, name: "Severity", description: "Information if it is left out" },
  to: { valueType: { type: "list@1", items: text }, optional: true, description: "The recipients: role:administrator, role:developer, which administrators also get, or role:everybody. Everybody if it is left out" },
  about: { valueType: reference, optional: true, description: "The ID of the object that it is about" },
  leadsTo: { valueType: reference, optional: true, description: "A place in Framework1, such as #/admin" },
} as const;

export async function startNotifications({ hub, coreDb }: { hub: Hub; coreDb: CoreDb }): Promise<Notifications> {
  const saved = (await coreDb.getPrivate(savedCurrent)) as { last: number; current: Current[] } | undefined;
  let last = saved?.last ?? 0;
  const current = new Map((saved?.current ?? []).map((each) => [each.id, each]));
  /** The latest first. */
  let log = ((await coreDb.getPrivate(savedLog)) ?? []) as Logged[];

  const saveCurrent = () => coreDb.savePrivate(savedCurrent, { last, current: [...current.values()] });
  const saveLog = () => coreDb.savePrivate(savedLog, log);

  const objectOf = ({ sent, source, sourceName, startedAt, endedAt, level, to }: Current) => {
    const { title, text, about, leadsTo } = sent;
    const values = Object.entries({ title, text, level, to, source, sourceName, about, leadsTo, startedAt, endedAt }).filter(([, value]) => value !== undefined);
    return { type: ["notification@1"], name: title, outputs: Object.fromEntries(values.map(([name, value]) => [name, { value }])) };
  };
  const counts = () => Object.fromEntries(notificationSeverities.map(({ value, several }) => [several, { value: [...current.values()].filter(({ level }) => level === value).length }]));
  const ownObject = () => ({ type: ["notifications@1"], name: "Notifications", outputs: counts(), calls: callsOn(calls) });

  /** Whether the disk was full when something was to be saved. */
  let hasUnsaved = false;

  /** Changes what is in the memory and saves it. While the disk is full, it is saved later. When it cannot be saved for another reason, nothing is changed. */
  async function change(next: { log?: Logged[]; current?: (notifications: typeof current) => void }) {
    const before = { log, current: [...current] };
    if (next.log) log = next.log;
    next.current?.(current);
    try {
      // The log first, since a notification that is in both places is better than one that is in none.
      if (next.log) await saveLog();
      if (next.current) await saveCurrent();
    } catch (error) {
      if (isDiskFull(error)) return void (hasUnsaved = true);
      log = before.log;
      current.clear();
      for (const [id, notification] of before.current) current.set(id, notification);
      throw error;
    }
  }

  async function saveUnsaved() {
    if (!hasUnsaved) return;
    try {
      await saveLog();
      await saveCurrent();
      hasUnsaved = false;
    } catch (error) {
      if (!isDiskFull(error)) throw error;
    }
  }

  async function put(notification: Current, write: WriteNow) {
    await change({ current: (notifications) => notifications.set(notification.id, notification) });
    await write(notification.id, objectOf(notification));
    await write(notificationsId, ownObject());
  }

  /** It is not current any more. `closing` says who closed it, if anybody did. */
  async function moveToLog({ id, source, sourceName, sent, startedAt, endedAt, level, to }: Current, closing: { closedAt?: number; closedBy?: string }, write: WriteNow) {
    const now = Date.now();
    const { key, title, text, about, leadsTo } = sent;
    const isOngoing = key !== undefined && endedAt === undefined && closing.closedAt !== undefined;
    const ended = key === undefined ? undefined : (endedAt ?? (isOngoing ? undefined : now));
    const entry: Logged = { id, title, text, level, to, source, sourceName, about, leadsTo, startedAt, endedAt: ended, ...closing, ...(isOngoing && { isOngoing, key }) };
    const kept = [entry, ...log].filter((each) => (each.closedAt ?? each.endedAt ?? each.startedAt) > now - keptFor).slice(0, mostLogged);
    await change({ log: kept, current: (notifications) => notifications.delete(id) });
    await write(id, null);
    await write(notificationsId, ownObject());
  }

  const choicesFor = async (source: string) => ((await hub.get(`${source}:config`)) ?? {}) as Choices;
  const shownAs = ({ level = "information", to = [roles.everybody] }: NotificationGiven, choices: Choices) => ({
    level: choices.level === undefined || choices.level === "as-sent" ? level : choices.level,
    to: choices.to === "administrators" ? [roles.administrator] : choices.to === "developers" ? [roles.developer] : choices.to === "everybody" ? [roles.everybody] : to,
  });

  async function show(source: string, sent: NotificationGiven, write: WriteNow): Promise<string | null> {
    const choices = await choicesFor(source);
    if (choices.enabled === false) return null;
    const { key } = sent;
    const shown = shownAs(sent, choices);
    const { name: sourceName = source } = (await hub.get(source)) as LiveObject;
    const ofSource = [...current.values()].filter((each) => each.source === source);
    const before = key === undefined ? undefined : ofSource.find((each) => each.sent.key === key);
    if (before) {
      const { endedAt, ...others } = before;
      const changed = { ...others, sourceName, sent, ...shown };
      if (!Bun.deepEquals(changed, before)) await put(changed, write);
      return before.id;
    }
    const closed = key === undefined ? undefined : log.find((each) => each.isOngoing && each.source === source && each.key === key);
    if (closed && !isHigher(shown.level, closed.level)) return null;
    if (ofSource.length >= mostOfSource) throw new F1Error("conflict", `"${sourceName}" has ${mostOfSource} notifications already that nobody has closed`);
    if (closed) await endClosed((each) => each === closed);
    const id = `f1/notification-${++last}`;
    await put({ id, source, sourceName, sent, startedAt: Date.now(), ...shown }, write);
    return id;
  }

  /** What was closed while its cause remained is over now. */
  async function endClosed(isOver: (entry: Logged) => boolean) {
    if (!log.some((each) => each.isOngoing && isOver(each))) return;
    const now = Date.now();
    const ended = log.map((each) => {
      if (!each.isOngoing || !isOver(each)) return each;
      const { key, isOngoing, ...others } = each;
      return { ...others, endedAt: now };
    });
    await change({ log: ended });
  }

  /** The cause of those whose key fits is gone. One that must be acknowledged stays. */
  async function end(source: string, isOver: (key: string) => boolean, write: WriteNow) {
    for (const each of [...current.values()]) {
      if (each.source !== source || each.sent.key === undefined || !isOver(each.sent.key)) continue;
      if (!severityOf(each.level).mustBeAcknowledged) await moveToLog(each, {}, write);
      else if (each.endedAt === undefined) await put({ ...each, endedAt: Date.now() }, write);
    }
    await endClosed((each) => each.source === source && isOver(each.key!));
  }

  async function requireSource(source: string, client: string) {
    if (ownerOf(source) !== client) throw new F1Error("not-allowed", `"${client}" can only send notifications from a source of its own`);
    const object = (await hub.get(source)) as LiveObject | undefined;
    if (!object?.type.includes("notification-source@1")) throw new F1Error("not-found", `There is no notification source with the ID "${source}"`);
  }

  function requireReadable({ title, to, leadsTo }: NotificationGiven) {
    if (title.trim() === "") throw new F1Error("invalid", "A notification must have a title");
    // Anything else could be an address that runs a program in the page.
    if (leadsTo !== undefined && !leadsTo.startsWith("#/")) throw new F1Error("invalid", "leadsTo must be a place in Framework1, which begins with #/");
    const wrong = to?.find((target) => !(Object.values(roles) as string[]).includes(target));
    if (wrong !== undefined || to?.length === 0) throw new F1Error("invalid", `A notification can be sent to ${Object.values(roles).join(" or ")}${wrong === undefined ? "" : `, and not to "${wrong}"`}`);
  }

  const nameOf = async (client: string) => ((await hub.get(`client/${client}`)) as LiveObject | undefined)?.name ?? client;

  const calls: OwnCalls = {
    show: {
      needs: "use",
      definition: { description: "Shows a notification, or changes the one with the same key. Returns its ID, or nothing when nobody is to see it", arguments: showArguments, result: "json@1" },
      async carryOut(_name, given, _change, { client, write }) {
        const sent = Object.fromEntries(Object.keys(showArguments).flatMap((name) => (name === "source" || given[name] === undefined ? [] : [[name, given[name]]]))) as unknown as NotificationGiven;
        requireReadable(sent);
        await requireSource(given.source as string, client);
        return { result: await show(given.source as string, sent, write) };
      },
    },
    end: {
      needs: "use",
      definition: {
        description: "Says that what a notification is about is over. Without a key, everything that the source has going on is",
        arguments: { source: showArguments.source, key: { valueType: text, optional: true }, keysFrom: { valueType: text, optional: true, description: "Instead of a key: every key that begins with this is over" } },
      },
      async carryOut(_name, { source, key, keysFrom = "" }, _change, { client, write }) {
        await requireSource(source as string, client);
        await end(source as string, (each) => (key === undefined ? each.startsWith(keysFrom as string) : each === key), write);
      },
    },
    close: {
      needs: "use",
      definition: { description: "Closes or acknowledges a notification, for everybody who gets it", arguments: { id: { valueType: text } } },
      async carryOut(_name, { id }, _change, { client, role, write }: AskedBy) {
        const found = current.get(id as string);
        // Two people can close it at the same moment.
        if (!found) return;
        if (!isForRole(found.to, role)) throw new F1Error("not-allowed", "Only somebody who gets this notification can close it");
        await moveToLog(found, { closedAt: Date.now(), closedBy: await nameOf(client) }, write);
      },
    },
    log: {
      needs: "use",
      definition: {
        description: "Returns the notifications that are not current any more, the latest first",
        arguments: { most: { valueType: { type: "number@1", min: 1, max: mostLogged }, optional: true, description: "How many. 200 if it is left out" } },
        result: "json@1",
      },
      async carryOut(_name, { most = 200 }, _change, { role }) {
        const seen = log.filter(({ to }) => isForRole(to, role)).slice(0, most as number);
        return { result: seen.map(({ key, ...entry }) => entry) };
      },
    },
  };

  hub.onConfigured(async (id, write) => {
    const ofSource = [...current.values()].filter(({ source }) => source === id);
    if (ofSource.length === 0) return;
    const choices = await choicesFor(id);
    for (const each of ofSource) {
      if (choices.enabled === false) await moveToLog(each, {}, write);
      else await put({ ...each, ...shownAs(each.sent, choices) }, write);
    }
  });

  const outputs = Object.fromEntries(notificationSeverities.map(({ name, several }) => [several, { portType: "state", valueType: "number@1", name: several === "information" ? name : `${name}s`, description: "How many there are now" }]));
  hub.answerCalls(notificationsId, calls);
  await hub.announce("type/notifications@1", { type: ["type@1"], description: "The current notifications, and the calls to show, end and close them", definition: { outputs, calls: definitionOf(calls) } });
  await hub.announce(notificationsId, ownObject());
  for (const each of current.values()) await hub.announce(each.id, objectOf(each));

  return {
    async ownSource(name, { name: title, description }) {
      const source = `f1/${name}`;
      await hub.announce(source, { type: ["notification-source@1"], name: title, description, definition: { config: notificationSourceConfig } });
      return {
        now: (cases) =>
          void hub
            .inTurn(async (write) => {
              await end(source, (key) => !cases.some((each) => each.key === key), write);
              for (const each of cases) await show(source, each, write);
              await saveUnsaved();
            })
            .catch(logProblem),
      };
    },
  };
}
