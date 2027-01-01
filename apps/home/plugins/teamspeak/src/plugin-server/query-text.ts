/** How ServerQuery writes things: one line for each answer, `|` between items, and a space between the fields of an item. */

/** What cannot be written as it is, since it separates something. */
const escapes: Readonly<Record<string, string>> = { "\\": "\\\\", "/": "\\/", " ": "\\s", "|": "\\p", "\x07": "\\a", "\b": "\\b", "\f": "\\f", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\v": "\\v" };
const unescapes = new Map(Object.entries(escapes).map(([character, written]) => [written, character]));

export function escaped(text: string): string {
  return text.replace(/[\\/ |\x07\b\f\n\r\t\v]/g, (character) => escapes[character]!);
}

const unescaped = (text: string) => text.replace(/\\./g, (written) => unescapes.get(written) ?? written);

/** The fields of one thing, such as a channel, by their names. One without a value is an empty text. */
export type QueryItem = Readonly<Record<string, string>>;

export function readItems(line: string): QueryItem[] {
  if (line === "") return [];
  return line.split("|").map((item) => Object.fromEntries(item.split(" ").filter(Boolean).map(readField)));
}

function readField(field: string): [string, string] {
  const end = field.indexOf("=");
  return end === -1 ? [field, ""] : [field.slice(0, end), unescaped(field.slice(end + 1))];
}

/** What went wrong, from the last line of an answer, such as `error id=0 msg=ok`. The server can add more in `extra_msg`, such as how long to wait. */
export function readProblem(line: string): { id: number; text: string } | undefined {
  const { id, msg, extra_msg } = readItems(line)[0] ?? {};
  return id === "0" ? undefined : { id: Number(id), text: [msg, extra_msg].filter(Boolean).join(", ") };
}
