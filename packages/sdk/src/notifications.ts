import { notificationSourceConfig, type NotificationGiven } from "@f1/protocol";
import type { Scope } from "./scope.ts";
import { notificationSource } from "./shared-types.ts";

/**
 * Something that notifications come from, such as "Low batteries". Get one with `notificationsFrom`, which announces an object for it, where an administrator can
 * disable it, and choose the level and who gets the notifications. Then use `show`, and `end` when what was told about is over.
 */
export interface NotificationSource {
  /** The ID of its object. */
  readonly id: string;
  /** Returns the ID of the notification, or `null` when nobody is to see it, such as when it has been closed already or the source is disabled. */
  show(given: NotificationGiven): Promise<string | null>;
  /** What the key was used for is over. Without a key, everything that goes on is, and with `startsWith` all whose key begins with it. */
  end(key?: string | { readonly startsWith: string }): Promise<void>;
  rename(name: string): void;
  /** Removes the object. What is shown ends. */
  remove(): Promise<void>;
}

export function notificationsFrom(f1: Scope, objectName: string, { name, description }: { name: string; description?: string }): NotificationSource {
  const object = f1.announce(objectName, { type: [notificationSource], name, ...(description !== undefined && { description }), definition: { config: notificationSourceConfig } });
  const source = object.id;
  const end: NotificationSource["end"] = async (key) => void (await f1.call("f1/notifications:calls.end", { source, ...(typeof key === "object" ? { keysFrom: key.startsWith } : key !== undefined && { key }) }));
  return {
    id: source,
    show: ({ ...given }) => f1.call("f1/notifications:calls.show", { source, ...given }) as Promise<string | null>,
    end,
    rename: (name) => object.patch({ name }),
    async remove() {
      await end().finally(() => object.remove());
    },
  };
}
