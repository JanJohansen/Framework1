/** What the page knows about the app from its first moment, also without a connection. The server has put it in the head of the page. */
export interface AppOfPage {
  /** What people call the app, such as "Home 1". */
  readonly title: string;
  /** The same where there is little room, such as "H1". */
  readonly shortTitle: string;
  /** The address of its icon, if it has one. */
  readonly icon: string | undefined;
  /** What prints an administrator code on the computer where the app runs. */
  readonly administratorCodeCommand: string;
}

const named = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

export const appOfPage: AppOfPage = {
  title: named("application-name") ?? "Framework1",
  shortTitle: named("apple-mobile-web-app-title") ?? "F1",
  icon: document.querySelector('link[rel="icon"]')?.getAttribute("href") ?? undefined,
  administratorCodeCommand: named("f1-administrator-code") ?? "bun run administrator-code",
};
