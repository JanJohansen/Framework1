import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Mode } from "@orchestrator/sdk";
import { runCommand } from "@orchestrator/sdk/guard";
import { mkdir, mkdtemp, realpath, rm, symlink, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { difference, wishOf } from "../src/plugin-server/own-tools.ts";

// The guard with real folders and links, as a model that wants to get out would try it.
let base: string;
let folder: string;
const allowed = ["bun run test"];
const signal = new AbortController().signal;
const wish = (name: string, given: Record<string, unknown>, mode: Mode = "Accept edits") => wishOf(name, given, { folder, mode, allowed });
const may = (name: string, given: Record<string, unknown>, mode?: Mode) => wish(name, given, mode).decision.may;

beforeAll(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), "f1-guard-")));
  folder = join(base, "project");
  await mkdir(join(folder, "src"), { recursive: true });
  await mkdir(join(base, "project-2"));
  await mkdir(join(base, "gone"));
  await Bun.write(join(base, "secret.txt"), "secret");
  await symlink(base, join(folder, "way-out"), "junction");
  await symlink(join(base, "gone"), join(folder, "nowhere"), "junction");
  await rm(join(base, "gone"), { recursive: true });
});

afterAll(async () => {
  // Only the links, and not what they lead to.
  await unlink(join(folder, "way-out"));
  await unlink(join(folder, "nowhere"));
  await rm(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});

test("a path inside the folder is allowed, and one outside is asked about, however it is written", () => {
  const inside = ["src/a.ts", ".", "src/../b.ts", "..gitignore", join(folder, "a.ts")];
  const outside = ["../secret.txt", "src/../../secret.txt", "..", "../project-2/a.ts", join(base, "secret.txt"), "way-out/secret.txt", "way-out/new/file.txt"];
  for (const name of ["read_file", "write_file"]) {
    for (const path of inside) expect([name, path, may(name, { path, content: "x" })]).toEqual([name, path, "yes"]);
    for (const path of outside) expect([name, path, may(name, { path, content: "x" })]).toEqual([name, path, "ask"]);
  }
  expect(may("find_in_files", { text: "x", path: ".." })).toBe("ask");
});

test("what nobody can say where leads, and other computers, are refused", () => {
  for (const path of ["nowhere/file.txt", "\\\\server\\share\\a.txt", "//server/share/a.txt", "a.txt:hidden", ".. /secret.txt", "src/NUL", "a\0b"]) expect([path, may("read_file", { path })]).toEqual([path, "no"]);
});

test("writing depends on the mode, and what belongs to Git is always asked about", () => {
  expect(may("write_file", { path: "a.ts", content: "x" }, "Manual")).toBe("ask");
  expect(may("write_file", { path: "a.ts", content: "x" }, "Plan")).toBe("no");
  expect(may("write_file", { path: "../a.ts", content: "x" }, "Plan")).toBe("no");
  expect(may("write_file", { path: ".GIT/hooks/pre-commit", content: "x" })).toBe("ask");
});

test("only a command that is exactly as on the list runs without asking", () => {
  for (const mode of ["Plan", "Manual", "Accept edits"] as const) {
    expect(may("run_command", { command: "bun run test" }, mode)).toBe("yes");
    for (const command of ["bun run test; dir", "BUN run test", "bun run test --watch", "dir"]) expect(may("run_command", { command }, mode)).toBe(mode === "Plan" ? "no" : "ask");
  }
  expect(wish("run_command", { command: "dir" }, "Plan").decision.because).toContain("`bun run test`");
});

test("a link that is put there after the question is not followed", async () => {
  const later = join(folder, "later");
  await mkdir(later);
  const asked = wish("write_file", { path: "later/a.txt", content: "x" }, "Manual");
  await rm(later, { recursive: true });
  await symlink(join(base, "project-2"), later, "junction");
  expect((await asked.run(signal)).failed).toBe(true);
  expect(await Bun.file(join(base, "project-2", "a.txt")).exists()).toBe(false);
  await unlink(later);
});

test("files are written, read and searched, and a search does not follow links", async () => {
  await wish("write_file", { path: "deep/down/a.txt", content: "One\nTwo\n" }).run(signal);
  expect((await wish("read_file", { path: "deep/down/a.txt" }).run(signal)).output).toBe("One\nTwo\n");
  expect((await wish("find_in_files", { text: "tWO" }).run(signal)).output).toMatch(/a\.txt:2: Two$/);
  expect((await wish("find_in_files", { text: "secret" }).run(signal)).output).toBe("Nothing was found.");
});

test("a question about a change shows only the lines that are different", () => {
  expect(difference("a\nb\nc", "a\nx\nc")).toBe("From line 2:\n- b\n+ x");
  expect(difference(undefined, "a\nb")).toBe("+ a\n+ b");
});

test("a command runs in the folder, without the secrets of F1, and says its exit code", async () => {
  process.env.F1_SECRET = "hidden";
  const command = process.platform === "win32" ? `Write-Output "key=[$env:F1_SECRET] æ"; cmd /c exit 3` : `echo "key=[$F1_SECRET] æ"; exit 3`;
  const { output, failed } = await runCommand(command, folder, signal);
  delete process.env.F1_SECRET;
  expect(output.replaceAll("\r", "")).toBe("key=[] æ\nExit code 3.");
  expect(failed).toBe(true);
});
