import { F1Error } from "@f1/protocol";

/** A file for the browser. `isTemporary` says that it is deleted when it has been sent. */
export interface OfferedFile {
  readonly path: string;
  /** What the browser calls it. */
  readonly name: string;
  readonly isTemporary: boolean;
}

/** What a key can be used for. A file can still be on its way, and the browser then waits for it. */
export type FileTicket = { readonly download: Promise<OfferedFile> } | { readonly upload: true };

/** How long a key can be used, in milliseconds. */
const validFor = 60_000;

/**
 * The right to fetch or send one file over HTTP. A page makes up a key and gives it with a call, which only an administrator can make, and then uses the
 * key as an address. `createFileTickets` makes it. A key works once, and for a minute.
 */
export interface FileTickets {
  /** Fails if the key is so short that it could be guessed. `expired` is called if nobody uses it. */
  add(key: string, ticket: FileTicket, expired?: () => void): void;
  /** Gives what the key is for, which can be `undefined`, and forgets it. */
  take(key: string): FileTicket | undefined;
  clear(): void;
}

export function createFileTickets(): FileTickets {
  const tickets = new Map<string, { ticket: FileTicket; timer: ReturnType<typeof setTimeout> }>();
  return {
    add(key, ticket, expired) {
      requireKey(key);
      const timer = setTimeout(() => {
        tickets.delete(key);
        expired?.();
      }, validFor);
      tickets.set(key, { ticket, timer });
    },
    take(key) {
      const found = tickets.get(key);
      clearTimeout(found?.timer);
      tickets.delete(key);
      return found?.ticket;
    },
    clear() {
      for (const { timer } of tickets.values()) clearTimeout(timer);
      tickets.clear();
    },
  };
}

export function requireKey(key: string): void {
  if (!/^[\w-]{32,100}$/.test(key)) throw new F1Error("invalid", "The key must have 32 to 100 letters, digits and hyphens, and must be impossible to guess");
}
