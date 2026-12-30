import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/* The small repo that real agents practise on: a tool that counts words, with a bug that a test shows, and a feature that is missing. */

const files: Record<string, string> = {
  "package.json": `${JSON.stringify({ name: "word-counter", private: true, type: "module", scripts: { test: "bun test" } }, null, 2)}\n`,
  "README.md": "# Word counter\n\nCounts the words in a text file.\n\n    bun src/main.ts notes.txt\n\nRun the tests with `bun run test`.\n",
  "notes.txt": "The   quick brown fox\njumps over the lazy dog.\n",
  "src/count.ts": `/** How many words a text has. */\nexport function countWords(text: string): number {\n  return text.split(" ").length;\n}\n`,
  "src/main.ts": `import { readFileSync } from "node:fs";\nimport { countWords } from "./count.ts";\n\nconst path = process.argv[2];\nif (!path) {\n  console.error("Give the path of a file.");\n  process.exit(1);\n}\nconsole.log(\`\${countWords(readFileSync(path, "utf8"))} words\`);\n`,
  "test/count.test.ts": `import { expect, test } from "bun:test";\nimport { countWords } from "../src/count.ts";\n\ntest("counts words with one space between them", () => {\n  expect(countWords("one two three")).toBe(3);\n});\n\ntest("counts words with several spaces and lines between them", () => {\n  expect(countWords("one   two\\nthree")).toBe(3);\n});\n`,
};

export const practiceRequest =
  "One test fails. Fix the bug. Then add an option --longest to src/main.ts, so that `bun src/main.ts notes.txt --longest` prints only the longest word of the file, without punctuation such as a full stop. If several are equally long, it is the first. Add tests for it.";

/** What the owner has agreed that real agents run without anybody there, 2026-12-30: the tests, and the practice program itself. */
export const practiceCommands = ["bun test", "bun run test", "bun src/main.ts notes.txt", "bun src/main.ts notes.txt --longest"];

/** Makes the repo with one commit. The folder must not be there. */
export function makeWordCounter(folder: string): void {
  if (existsSync(folder)) throw new Error(`${folder} is there already`);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  const git = (...command: string[]) => {
    const { exitCode, stderr } = Bun.spawnSync(["git", "-c", "core.autocrlf=false", "-c", "user.name=Practice", "-c", "user.email=practice@example.invalid", ...command], { cwd: folder });
    if (exitCode !== 0) throw new Error(`git ${command[0]}: ${stderr}`);
  };
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "A tool that counts words");
}

/** What the finished tool gets right. The last two are not in the request by name, but follow from it. */
export function judgeWordCounter(folder: string): Record<string, boolean> {
  const run = (...command: string[]) => {
    const { exitCode, stdout } = Bun.spawnSync(["bun", ...command], { cwd: folder, timeout: 20_000 });
    return { exitCode, text: stdout.toString().trim() };
  };
  const tests = run("test").exitCode === 0;
  const count = run("src/main.ts", "notes.txt").text === "9 words";
  const longest = run("src/main.ts", "notes.txt", "--longest").text === "quick";
  writeFileSync(join(folder, "nogit.other.txt"), "  a bee.\n\tcat dog! \n");
  writeFileSync(join(folder, "nogit.empty.txt"), "");
  const otherText = run("src/main.ts", "nogit.other.txt").text === "4 words" && run("src/main.ts", "nogit.other.txt", "--longest").text === "bee";
  const emptyText = run("src/main.ts", "nogit.empty.txt").text === "0 words";
  return { tests, count, longest, otherText, emptyText };
}
