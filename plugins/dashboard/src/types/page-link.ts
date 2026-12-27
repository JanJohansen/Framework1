/**
 * Where a page link leads: a place in F1, such as `#/dashboard/board-3`, or a page on the web. A place in F1 is kept without the server, since the same F1 can
 * be opened by an IP address and by a name. Only plain functions, which the page and the plugin server both use.
 */
const boardPattern = /^#\/dashboard\/([^/:]+)$/;

/** Nothing but these is a link, since an address such as `javascript:` would run a program in the page of whoever clicks it. */
export const isTarget = (value: unknown): value is string => typeof value === "string" && value.length <= 2000 && (/^#\/[^/]/.test(value) || (/^https?:\/\//i.test(value) && URL.canParse(value)));

/** Reads what somebody has written or pasted. `page` is the address of the page itself. `undefined` when it is no link. */
export function targetFrom(written: string, page: string): string | undefined {
  const text = written.trim();
  if (!isTarget(text)) return undefined;
  if (text.startsWith("#")) return text;
  const [wanted, own] = [new URL(text), new URL(page)];
  return wanted.origin === own.origin && wanted.pathname === own.pathname && isTarget(wanted.hash) ? wanted.hash : text;
}

export const targetOfBoard = (board: string) => `#/${board}`;

/** The ID of the dashboard that a link leads to, unless it leads to anything else, or also says how the dashboard is shown. */
export function boardOfTarget(target: string | undefined): string | undefined {
  const name = boardPattern.exec(target ?? "")?.[1];
  return name === undefined ? undefined : `dashboard/${name}`;
}

/** From a dashboard that fills the screen, the next one does so too. A tablet on the wall would otherwise get the menus of F1. */
export const hrefOf = (target: string, isFull: boolean) => (isFull && boardOfTarget(target) !== undefined ? `${target}:full` : target);
