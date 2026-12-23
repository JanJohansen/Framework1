import { relative } from "node:path";

/** What Vite says about one thing that is wrong. All of it can be missing. */
interface BuildError {
  message?: string;
  /** The file, perhaps with more after a question mark, when it is a part of a Vue file. */
  id?: string;
  loc?: { file?: string; line?: number; column?: number };
}

/**
 * Says in one line, for a person, what is wrong with the source code in the folder, such as `View.vue:2:6: Element is
 * missing end tag.` Vite itself gives a page of text with colours. `error` is what it has thrown.
 */
export function describeProblem(error: unknown, folder: string): string {
  const { errors } = error as { errors?: BuildError[] };
  const { message = String(error), id, loc } = errors?.[0] ?? (error as BuildError);
  const file = (loc?.file ?? id)?.split("?")[0];
  const place = file === undefined ? [] : [relative(folder, file).replaceAll("\\", "/"), ...(loc?.line === undefined ? [] : [loc.line, loc.column])];
  // It begins with a code for programs, and can repeat the file.
  const reason = message.split("\n")[0]!.replace(/^\[[^\]]+\] /, "").replace(` in ${id}`, "");
  return [...(place.length > 0 ? [place.join(":")] : []), reason].join(": ");
}
