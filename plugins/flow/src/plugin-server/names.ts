import { F1Error } from "@f1/sdk";

/** The name that a user has given something, without spaces around it. An empty one is refused. `what` begins the reason, such as "A flow". */
export function nameFrom(given: string, what: string): string {
  const name = given.trim();
  if (name === "") throw new F1Error("invalid", `${what} must have a name`);
  return name;
}

/**
 * What the ID of something new is made of, such as `evening-lights` for "Evening lights". It stays when that is renamed. `otherwise` is for a name
 * without a letter or a digit that an ID can have.
 */
export function freeSlug(name: string, otherwise: string, isTaken: (slug: string) => boolean): string {
  const plain = name.toLowerCase().replaceAll("æ", "ae").replaceAll("ø", "oe").replaceAll("å", "aa").normalize("NFKD").replace(/\p{M}/gu, "");
  const slug = plain.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || otherwise;
  if (!isTaken(slug)) return slug;
  let number = 2;
  while (isTaken(`${slug}-${number}`)) number++;
  return `${slug}-${number}`;
}
