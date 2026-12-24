/**
 * The rules for changing one user tag of an object from the panel. An administrator gives a tag a list of values, and the whole list
 * is sent as one patch of `userTags`. A tag without any value is removed, which the patch says with `null`. Plain functions, so the
 * rules are tested without the page. `undefined` means that nothing should be sent.
 */

/** The list of values that a tag has after a value is added, or `undefined` when there is nothing to add. */
export function userTagAfterAdding(existing: Readonly<Record<string, readonly string[]>>, name: string, value: string): string[] | undefined {
  const cleanName = name.trim();
  const cleanValue = value.trim();
  if (cleanName === "" || cleanValue === "") return undefined;
  const values = Object.hasOwn(existing, cleanName) ? existing[cleanName]! : [];
  return values.includes(cleanValue) ? undefined : [...values, cleanValue];
}

/**
 * The list of values that a tag has after a value is removed: `null` when none is left, which removes the tag, and `undefined`
 * when the tag does not have that value.
 */
export function userTagAfterRemoving(existing: Readonly<Record<string, readonly string[]>>, name: string, value: string): string[] | null | undefined {
  const values = Object.hasOwn(existing, name) ? existing[name] : undefined;
  if (!values?.includes(value)) return undefined;
  const rest = values.filter((item) => item !== value);
  return rest.length > 0 ? rest : null;
}
