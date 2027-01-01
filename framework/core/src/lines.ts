/** No line of the log is longer, so that a program that writes an endless one cannot fill up the memory. */
const longestLine = 4000;

/** `longest` is where a longer line is divided. Calls `onLine` with each line that a process writes, without its end. A program that shows its progress ends a line with only `\r`. Finished when the process has written the last one. */
export async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void, longest = longestLine): Promise<void> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const data of stream) {
    const lines = (rest + decoder.decode(data, { stream: true })).split(/\r\n|\n|\r(?!$)/);
    rest = lines.pop()!;
    for (const line of lines) divide(line);
    if (rest.length > longest) {
      divide(rest);
      rest = "";
    }
  }
  const last = rest.replace(/\r$/, "");
  if (last !== "") divide(last);

  function divide(line: string) {
    for (let place = 0; place === 0 || place < line.length; place += longest) onLine(line.slice(place, place + longest));
  }
}
