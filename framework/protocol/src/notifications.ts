import { administratorRole } from "./access.ts";
import type { ConfigDefinition } from "./definitions.ts";

/**
 * What a severity of notifications is, which is the only place that says so: the page, the blocks in flows and the choices of an administrator are made from
 * `notificationSeverities`. A new severity is a new entry there.
 */
export interface NotificationSeverity {
  readonly value: string;
  readonly name: string;
  /** Such as `alarm`, which the ports of the blocks in flows are named after. */
  readonly one: string;
  readonly several: string;
  /** The variable of the common look with its colour. */
  readonly colour: string;
  /** Its sign, as two paths with 24 units on each side: a shape that is filled with the colour, and the mark on it. Not everybody can tell the colours apart. */
  readonly sign: { readonly shape: string; readonly mark: string };
  /** How long its popup is shown, in milliseconds. Without it, the popup stays until the notification is closed. */
  readonly popupFor?: number;
  /** Whether it stays when its cause is gone, until somebody has acknowledged it. */
  readonly mustBeAcknowledged?: boolean;
}

/** From the least to the most serious. */
export const notificationSeverities = [
  { value: "information", name: "Information", one: "information", several: "information", colour: "--f1-good", sign: { shape: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z", mark: "M12 11.500v5.500M12 7.500h.01" }, popupFor: 8000 },
  { value: "warning", name: "Warning", one: "warning", several: "warnings", colour: "--f1-warning", sign: { shape: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z", mark: "M12 6.500v6.500M12 17.200h.01" } },
  { value: "alarm", name: "Alarm", one: "alarm", several: "alarms", colour: "--f1-bad", sign: { shape: "M12 2.500L23 21.500H1z", mark: "M12 9.500v5.500M12 18.200h.01" }, mustBeAcknowledged: true },
] as const satisfies readonly NotificationSeverity[];

export type NotificationSeverityName = (typeof notificationSeverities)[number]["value"];

/** What the severity is. One that this program does not know, such as from a newer F1, is treated as a warning. */
export function severityOf(name: unknown): NotificationSeverity {
  return notificationSeverities.find(({ value }) => value === name) ?? notificationSeverities[1];
}

/** Whether the first severity is more serious than the other. */
export function isHigher(first: unknown, second: unknown): boolean {
  const place = (name: unknown) => (notificationSeverities as readonly NotificationSeverity[]).indexOf(severityOf(name));
  return place(first) > place(second);
}

/** Who can get a notification, by role. */
export const roles = { administrator: "role:administrator", developer: "role:developer", everybody: "role:everybody" } as const;

/** Such as `role:administrator`. Those that begin with `user:` are for when F1 knows people. */
export type NotificationTarget = (typeof roles)[keyof typeof roles] | `user:${string}`;

/** Whether a client with this role, such as `role/guest`, gets what is sent to these. Administrators get what is for any role. */
export function isForRole(to: readonly string[], role: string | undefined): boolean {
  return to.some((target) => target === roles.everybody || (role !== undefined && target === role.replace("/", ":")) || (role === administratorRole && target.startsWith("role:")));
}

/** What a sender says about a notification. */
export interface NotificationGiven {
  /**
   * Identifies it within its source while its cause lasts, such as the ID of a device whose battery is low. The same key changes the
   * notification, and `end` with it says that it is over. Without a key, it is about something that has happened, and stays until somebody closes it.
   */
  readonly key?: string;
  readonly title: string;
  readonly text?: string;
  /** Its severity, `information` if it is left out. */
  readonly level?: NotificationSeverityName;
  /** Everybody if it is left out. */
  readonly to?: readonly NotificationTarget[];
  /** The ID of the object that it is about. */
  readonly about?: string;
  /** A place in F1 as in the address of the page, such as `#/admin`. */
  readonly leadsTo?: string;
}

/** A notification in the log, which is not current any more. The times are milliseconds since 1970 in UTC. */
export interface LoggedNotification {
  readonly id: string;
  readonly title: string;
  readonly text?: string;
  readonly level: string;
  readonly to: readonly string[];
  readonly source: string;
  readonly sourceName: string;
  readonly about?: string;
  readonly leadsTo?: string;
  readonly startedAt: number;
  readonly endedAt?: number;
  /** When and by whom it was closed or acknowledged. Missing when it ended by itself. */
  readonly closedAt?: number;
  readonly closedBy?: string;
  /** Whether it was closed while its cause remained, and the cause still does. */
  readonly isOngoing?: boolean;
}

const asSent = { value: "as-sent", name: "The source decides" };
/** What an administrator can choose for a source. It is a part of the object and not of its type, since a released type cannot get more severities. */
export const notificationSourceConfig = {
  enabled: { valueType: "boolean@1", default: true, name: "Enabled", description: "Whether it can show notifications" },
  level: { valueType: { type: "enum@1", choices: [asSent, ...notificationSeverities.map(({ value, name }) => ({ value, name }))] }, default: asSent.value, name: "Severity", description: "How serious its notifications are" },
  to: {
    valueType: { type: "enum@1", choices: [asSent, { value: "administrators", name: "Administrators" }, { value: "developers", name: "Developers" }, { value: "everybody", name: "Everybody" }] },
    default: asSent.value,
    name: "Recipients",
  },
} as const satisfies Record<string, ConfigDefinition>;
