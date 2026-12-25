/** A name for a file, without the characters that some computers do not allow in one. */
export const fileNameFrom = (name: string): string => name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "") || "flow";

/** Such as "1 flow" or "3 flows". */
export const countText = (count: number, what: string): string => `${count} ${what}${count === 1 ? "" : "s"}`;
