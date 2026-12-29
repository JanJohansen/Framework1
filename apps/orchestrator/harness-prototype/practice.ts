/** Makes the small repo that the agent works on: a tool that counts words, with a bug that a test shows, and a feature that is missing. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const files: Record<string, string> = {
  "package.json": `${JSON.stringify({ name: "word-counter", private: true, type: "module", scripts: { test: "bun test" } }, null, 2)}\n`,
  "README.md": `# Word counter\n\nCounts the words in a text file.\n\n    bun src/main.ts notes.txt\n\nRun the tests with \`bun run test\`.\n`,
  "notes.txt": `The   quick brown fox\njumps over the lazy dog.\n`,
  "src/count.ts": `/** How many words a text has. */\nexport function countWords(text: string): number {\n  return text.split(" ").length;\n}\n`,
  "src/main.ts": `import { readFileSync } from "node:fs";\nimport { countWords } from "./count.ts";\n\nconst path = process.argv[2];\nif (!path) {\n  console.error("Give the path of a file.");\n  process.exit(1);\n}\nconsole.log(\`\${countWords(readFileSync(path, "utf8"))} words\`);\n`,
  "test/count.test.ts": `import { expect, test } from "bun:test";\nimport { countWords } from "../src/count.ts";\n\ntest("counts words with one space between them", () => {\n  expect(countWords("one two three")).toBe(3);\n});\n\ntest("counts words with several spaces and lines between them", () => {\n  expect(countWords("one   two\\nthree")).toBe(3);\n});\n`,
};
export const practiceTask = "One test fails. Fix the bug. Then add an option --longest to src/main.ts, so that `bun src/main.ts notes.txt --longest` prints only the longest word of the file, without punctuation such as a full stop. If several are equally long, it is the first. Add tests for it.";

/** Does nothing when the folder is there already. */
export function makePractice(folder: string) {
  if (existsSync(folder)) return;
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
  for (const command of [["init", "-q", "-b", "main"], ["add", "-A"], ["commit", "-q", "-m", "A tool that counts words"]]) {
    const { exitCode, stderr } = Bun.spawnSync(["git", "-c", "core.autocrlf=false", ...command], { cwd: folder });
    if (exitCode) throw new Error(`git ${command[0]}: ${stderr}`);
  }
}
