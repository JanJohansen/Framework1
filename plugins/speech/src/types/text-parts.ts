/* Divides a text into the parts that are said one after the other, so that the first sound comes soon. The plugin server and the page both use it. */

/** In characters. What is shorter is said together with what is next to it, since a word or two alone sounds wrong. */
const shortest = 40;
/**
 * In characters, the longest that each part after the first sentence may be. A part must be made while the one before it is heard. OmniVoice needs 2 s for 300 characters and
 * 6 s for 600, and the first sentence often lasts only 3 s. Longer parts sound better, so they grow as soon as there is time for it.
 */
const longestParts = [300, 900, 2000];

/** The sentences of a text, each with the space after it. Together they are the whole text. */
const sentencesOf = (text: string) => [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)].map(({ segment }) => segment);

/**
 * How many characters of a text are to be said next, when `said` parts have been said before it. It is 0 when there is nothing yet, which happens only when the text is not complete,
 * since its last sentence can then go on.
 */
export function nextPart(text: string, said: number, { isComplete }: { isComplete: boolean }): number {
  const sentences = sentencesOf(text);
  if (!isComplete) sentences.pop();
  const longest = said === 0 ? 0 : longestParts[Math.min(said, longestParts.length) - 1]!;
  let length = 0;
  for (const sentence of sentences) {
    if (length >= shortest && length + sentence.length > longest) break;
    length += sentence.length;
  }
  if (isComplete) return text.length - length < shortest ? text.length : length;
  return length < shortest ? 0 : length;
}

/** All parts of a text that is complete. */
export function partsOf(text: string): string[] {
  const parts: string[] = [];
  for (let place = 0; place < text.length; place += parts.at(-1)!.length) parts.push(text.slice(place, place + nextPart(text.slice(place), parts.length, { isComplete: true })));
  return parts;
}
