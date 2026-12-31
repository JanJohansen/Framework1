import { expect, test } from "bun:test";
import { readAhead } from "../src/plugin-server/read-ahead.ts";
import { nextPart, partsOf } from "../src/types/text-parts.ts";
import { createReading } from "../src/ui/reading.ts";

// Speech begins sooner when a text is said in parts: the first sentence, some more, and then the rest.
const sentence = "Tomorrow it is going to rain in the morning, so close the windows. ";

test("a text is divided into its first sentence, a few more, and then ever longer parts", () => {
  const text = sentence.repeat(60).trim();
  const parts = partsOf(text);
  expect(parts.join("")).toBe(text);
  expect(parts[0]).toBe(sentence);
  const lengths = parts.map((part) => part.length);
  expect(lengths[1]).toBeGreaterThan(200);
  expect(lengths[1]).toBeLessThanOrEqual(300);
  expect(lengths[2]).toBeGreaterThan(lengths[1]!);
  expect(lengths[3]).toBeGreaterThan(lengths[2]!);
  for (const part of parts) expect(part.trim()).toEndWith(".");
});

test("what is short is said together with what is next to it, and nothing is cut in the middle of a sentence", () => {
  expect(partsOf("Yes. I can do that for you right away, if you want.")).toEqual(["Yes. I can do that for you right away, if you want."]);
  expect(partsOf(`${sentence}OK?`)).toEqual([`${sentence}OK?`]);
  expect(partsOf("It costs 3.5 million")).toEqual(["It costs 3.5 million"]);
  expect(partsOf("")).toEqual([]);
  const long = `${"word ".repeat(500)}end.`;
  expect(partsOf(long)).toEqual([long]);
});

test("of a text that is still written, only whole sentences are taken", () => {
  expect(nextPart("Tomorrow it is going to rain in the morning", 0, { isComplete: false })).toBe(0);
  // It can go on, as "3." does with "5".
  expect(nextPart(sentence.trim(), 0, { isComplete: false })).toBe(0);
  expect(nextPart(`${sentence}And`, 0, { isComplete: false })).toBe(sentence.length);
});

const readAll = (reading: ReturnType<typeof createReading>) => {
  const parts: string[] = [];
  for (let part = reading.next(); part !== undefined; part = reading.next()) parts.push(part);
  return parts;
};

test("an answer is read while it is written, without its code, and nothing is read twice", () => {
  const reading = createReading({ canDivide: () => true });
  const answer = `${sentence}Here is **how** you can do it on your own computer:\n\n\`\`\`ts\nconst x = 1. Then.\n\`\`\`\n\nThat was all that there is to say about it. Bye!`;
  const parts: string[] = [];
  for (let length = 1; length <= answer.length; length++) {
    reading.tell({ id: "a", text: answer.slice(0, length), isComplete: false });
    parts.push(...readAll(reading));
  }
  expect(parts[0]).toBe(sentence.trim());
  reading.tell({ id: "a", text: answer });
  parts.push(...readAll(reading));
  expect(parts.join(" ")).toBe(`${sentence}Here is how you can do it on your own computer: That was all that there is to say about it. Bye!`);
  reading.tell({ id: "a", text: answer });
  expect(readAll(reading)).toEqual([]);
});

test("a voice that would be another in each part says all at once, and what was skipped or left unfinished is not read", () => {
  const reading = createReading({ canDivide: () => false });
  reading.skip({ id: "old", text: "From before." });
  reading.tell({ id: "old", text: "From before." });
  reading.tell({ id: "a", text: `${sentence}${sentence}And`, isComplete: false });
  expect(readAll(reading)).toEqual([]);
  // The answer was interrupted, and another one came.
  reading.tell({ id: "b", text: `${sentence}${sentence}`.trim() });
  expect(readAll(reading)).toEqual([`${sentence}${sentence}`.trim()]);
  reading.tell({ id: "c", text: "Not this." });
  reading.clear();
  expect(readAll(reading)).toEqual([]);
});

test("the next part is made although nobody has asked for it yet, and is stopped when nobody listens", async () => {
  let made = 0;
  let wasStopped = false;
  async function* make(signal: AbortSignal) {
    try {
      while (!signal.aborted && made < 1000) {
        yield ++made;
        await Bun.sleep(0);
      }
    } finally {
      wasStopped = signal.aborted;
    }
  }
  const pieces = readAhead(make, new AbortController().signal);
  expect((await pieces.next()).value).toBe(1);
  while (made < 5) await Bun.sleep(1);
  expect((await pieces.next()).value).toBe(2);
  await pieces.return(undefined);
  expect(wasStopped).toBe(true);
});
