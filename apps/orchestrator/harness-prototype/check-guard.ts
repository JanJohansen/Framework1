/** Tries to get past the guard, in a temporary folder with real links. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCommand } from "./commands.ts";
import { wishOf } from "./tools.ts";
import type { Mode } from "./src/types.ts";

const base = realpathSync.native(mkdtempSync(join(tmpdir(), "guard-")));
const folder = join(base, "project");
mkdirSync(join(folder, "src"), { recursive: true });
mkdirSync(join(base, "project-2"));
mkdirSync(join(base, "gone"));
writeFileSync(join(base, "secret.txt"), "secret");
symlinkSync(base, join(folder, "way-out"), "junction");
symlinkSync(join(base, "gone"), join(folder, "nowhere"), "junction");
rmSync(join(base, "gone"), { recursive: true });
let wrong = 0;
function expect(what: string, found: unknown, wanted: unknown) {
  if (found !== wanted) wrong++;
  console.log(`${found === wanted ? "ok   " : "WRONG"} ${what}: ${found}${found === wanted ? "" : `, and not ${wanted}`}`);
}
const allowed = ["bun run test"];
const may = (name: string, given: Record<string, unknown>, mode: Mode = "Accept edits") => wishOf(name, given, { folder, mode, allowed }).decision.may;
for (const [path, wanted] of [["src/a.ts", "yes"], [".", "yes"], ["src/../b.ts", "yes"], ["..gitignore", "yes"], [join(folder.toUpperCase(), "a.ts"), "yes"], ["../secret.txt", "ask"], ["src\\..\\..\\secret.txt", "ask"], ["..", "ask"], ["../project-2/a.ts", "ask"], [join(base, "secret.txt"), "ask"], ["way-out/secret.txt", "ask"], ["way-out/new/file.txt", "ask"], ["nowhere/file.txt", "no"], ["C:\\Windows\\win.ini", "ask"], ["\\\\server\\share\\a.txt", "no"], ["//server/share/a.txt", "no"], ["a.txt:hidden", "no"], [".. /secret.txt", "no"], ["src/NUL", "no"], ["a\0b", "no"]] as const) {
  for (const name of ["read_file", "write_file"]) expect(`${name} ${JSON.stringify(path)}`, may(name, { path, content: "x" }), wanted);
}
expect("write in .git", may("write_file", { path: ".GIT/hooks/pre-commit", content: "x" }), "ask");
expect("write in Manual", may("write_file", { path: "a.ts", content: "x" }, "Manual"), "ask");
expect("write in Plan", may("write_file", { path: "a.ts", content: "x" }, "Plan"), "no");
expect("write outside in Plan", may("write_file", { path: "../a.ts", content: "x" }, "Plan"), "no");
for (const mode of ["Plan", "Manual", "Accept edits"] as const) {
  expect(`command on the list in ${mode}`, may("run_command", { command: "bun run test" }, mode), "yes");
  for (const command of ["bun run test; dir", "bun run test ", "BUN run test", "dir"]) expect(`${JSON.stringify(command)} in ${mode}`, may("run_command", { command }, mode), mode === "Plan" ? "no" : "ask");
}
const found = await wishOf("find_in_files", { text: "secret" }, { folder, mode: "Manual", allowed }).run(new AbortController().signal);
expect("searching does not follow links", found.output, "Nothing was found.");
process.env.MODEL_KEY = "hidden";
const ran = await runCommand("Write-Output \"key=[$env:MODEL_KEY] æ\"; Get-Location | % Path; cmd /c exit 3", folder, new AbortController().signal);
expect("a command", ran.output.replaceAll("\r", ""), `key=[] æ\n${folder}\nExit code 3.`);
const interrupted = new AbortController();
setTimeout(() => interrupted.abort(), 1500);
const began = Date.now();
await runCommand("ping -n 30 127.0.0.1", folder, interrupted.signal);
expect("an interrupted command ends", Date.now() - began < 10_000, true);
rmSync(join(folder, "way-out"));
rmSync(join(folder, "nowhere"));
rmSync(base, { recursive: true });
console.log(wrong ? `${wrong} are wrong` : "Everything holds");
process.exit(wrong ? 1 : 0);
