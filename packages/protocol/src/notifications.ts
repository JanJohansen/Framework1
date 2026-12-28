import type { ConfigDefinition } from "./definitions.ts";

/**
 * What a level of notifications is, which is the only place that says so: the page, the blocks in flows and the choices of an administrator are made from
 * `notificationLevels`. A new level is a new entry there.
 */
export interface NotificationLevel {
  readonly value: string;
  readonly name: string;
  /** Such as `alarm`, which the ports of the blocks in flows are named after. */
  readonly one: string;
  readonly several: string;
  /** The variable of the common look with its colour. */
  readonly colour: string;
  /** What is drawn on it, as the path of an icon with 24 units on each side, since not everybody can tell the colours apart. */
  readonly icon: string;
  /** How long its popup is shown, in milliseconds. Without it, the popup stays until the notification is closed. */
  readonly popupFor?: number;
  /** Whether it stays when its cause is gone, until somebody has acknowledged it. */
  readonly mustBeAcknowledged?: boolean;
}

/** From the least to the most serious. */
export const notificationLevels = [
  { value: "information", name: "Information", one: "information", several: "information", colour: "--f1-good", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.5v.5", popupFor: 8000 },
  { value: "warning", name: "Warning", one: "warning", several: "warnings", colour: "--f1-warning", icon: "M12 4 2.8 20h18.4L12 4M12 10v5M12 17.200v.3" },
  { value: "alarm", name: "Alarm", one: "alarm", several: "alarms", colour: "--f1-bad", icon: "M8.300 3h7.400L21 8.300v7.400L15.700 21H8.300L3 15.700V8.300L8.300 3M12 7.500v5.500M12 16v.3", mustBeAcknowledged: true },
] as const satisfies readonly NotificationLevel[];

export type NotificationLevelName = (typeof notificationLevels)[number]["value"];

/** What the level is. One that this program does not know, such as from a newer F1, is treated as a warning. */
export function levelOf(name: unknown): NotificationLevel {
  return notificationLevels.find(({ value }) => value === name) ?? notificationLevels[1];
}

/** Whether the first level is more serious than the other. */
export function isHigher(first: unknown, second: unknown): boolean {
  const place = (name: unknown) => (notificationLevels as readonly NotificationLevel[]).indexOf(levelOf(name));
  return place(first) > place(second);
}

/** Who can get a notification, by role. */
export const roles = { administrator: "role:administrator", everybody: "role:everybody" } as const;

/** Such as `role:administrator`. Those that begin with `user:` are for when F1 knows people. */
export type NotificationTarget = (typeof roles)[keyof typeof roles] | `user:${string}`;

/** Whether somebody who is an administrator, or is not, gets what is sent to these. */
export function isForRole(to: readonly string[], isAdministrator: boolean): boolean {
  return to.includes(roles.everybody) || (isAdministrator && to.includes(roles.administrator));
}

/** What a sender says about a notification. */
export interface NotificationGiven {
  /**
   * What tells it from the others of the same source, while something is the case, such as the ID of a device whose battery is low. The same key changes the
   * notification, and `end` with it says that it is over. Without a key, it is about something that has happened, and stays until somebody closes it.
   */
  readonly key?: string;
  readonly title: string;
  readonly text?: string;
  /** `information` if it is left out. */
  readonly level?: NotificationLevelName;
  /** Everybody if it is left out. */
  readonly to?: readonly NotificationTarget[];
  /** The ID of the object that it is about. */
  readonly about?: string;
  /** A place in F1 as in the address of the page, such as `#/admin`. */
  readonly leadsTo?: string;
}

/** A notification that is not current any more. The times are milliseconds since 1970 in UTC. */
export interface EarlierNotification {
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

const asSent = { value: "as-sent", name: "As sent" };
/** What an administrator can choose for a source. It is a part of the object and not of its type, since a released type cannot get more levels. */
export const notificationSourceConfig = {
  enabled: { valueType: "boolean@1", default: true, name: "Enabled", description: "Whether it can show notifications" },
  level: { valueType: { type: "enum@1", choices: [asSent, ...notificationLevels.map(({ value, name }) => ({ value, name }))] }, default: asSent.value, name: "Level", description: "How serious its notifications are" },
  to: {
    valueType: { type: "enum@1", choices: [asSent, { value: "administrators", name: "Administrators" }, { value: "everybody", name: "Everybody" }] },
    default: asSent.value,
    name: "Who gets them",
  },
} as const satisfies Record<string, ConfigDefinition>;
