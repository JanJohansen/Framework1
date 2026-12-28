import { expect, test } from "bun:test";
import ts from "typescript";
import { completeSettings, scriptBlock } from "../src/types/block-types.ts";
import { declarationsFor, scriptChecks } from "../src/types/script-declarations.ts";

const ports = {
  inputs: [{ name: "limit", valueType: "number@1" }, { name: "data", valueType: "json@1" }],
  outputs: [{ name: "tooWarm", valueType: "boolean@1" }],
  calls: [{ name: "reset", valueType: "none" }, { name: "say", valueType: "string@1" }],
  events: [{ name: "wasReset", valueType: "none" }, { name: "said", valueType: "string@1" }],
};

/** What TypeScript says is wrong with the code, with the same options as in the editor. */
function mistakesIn(code: string, settings: object = ports): string[] {
  const files = new Map([["script.ts", code], ["ports.d.ts", declarationsFor(settings as never)]]);
  const options = { ...scriptChecks, lib: ["lib.esnext.d.ts"], types: [], noEmit: true } as ts.CompilerOptions;
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (name, target) => (files.has(name) ? ts.createSourceFile(name, files.get(name)!, target) : getSourceFile(name, target));
  host.fileExists = (name) => files.has(name) || fileExists(name);
  host.readFile = (name) => files.get(name) ?? readFile(name);
  const program = ts.createProgram([...files.keys()], options, host);
  return ts.getPreEmitDiagnostics(program).map(({ messageText, file }) => `${file?.fileName}: ${ts.flattenDiagnosticMessageText(messageText, " ")}`);
}

test("a new script has no mistakes", () => {
  const settings = completeSettings(scriptBlock, scriptBlock.startsWith!);
  expect(mistakesIn(settings.code as string, settings)).toEqual([]);
});

test("what a script finds and tells is known, and cannot be changed", () => {
  const code = `function setup() {
    const following = objects.follow({ type: ["device", "client@1"], tags: { room: "hall" } }, (object, before) => {
      if (object.outputs.power?.value < 15 && before?.online) notifications.show(object.id, { title: object.name, level: "warning", to: ["role:administrator"], about: object.id });
    }, ({ id }) => notifications.end(id));
    following.ready.then(() => following.stop());
    objects.followValue("hue/lamp:outputs.on.value", (value) => log(value));
    notifications.show({ title: "Once" });
  }`;
  expect(mistakesIn(code)).toEqual([]);
  const wrong = `async function setup() {
    const [lamp] = await objects.find("hue/lamp");
    lamp.outputs.on.value = true;
    notifications.show("key", { title: "One", level: "loud" });
  }`;
  expect(mistakesIn(wrong).length).toBe(2);
});

test("everything that a script can use is known", () => {
  const code = `let count = 0;
    const answer = await fetch("http://localhost/");
    async function setup() {
      inputs.limit.onChange((value) => { count += value; outputs.tooWarm.value = value.toFixed(1) === "2.0"; });
      inputs.data.onSet((value) => log(value.anything.at.all));
      calls.reset.onCall(async () => { outputs.wasReset.emit(); });
      calls.say.onCall((text) => outputs.said.emit(text.trim()));
      const timer = setInterval(() => console.log(inputs.limit.value ?? 5), 1000);
      clearInterval(timer);
      setTimeout(() => log("Later", count, answer.ok), 10);
      const { readFile } = await import("node:fs/promises");
      log(await readFile("x"), Bun.version, process.env.HOME, new URL("http://f1").host, JSON.stringify({}), Buffer.from("x"));
      function helper(untyped) { return untyped; }
      try { helper(1); } catch (error) { log(error.message); }
    }
    function cleanup() { outputs.tooWarm.value = false; }`;
  expect(mistakesIn(code)).toEqual([]);
});

test("what does not fit the ports is a mistake", () => {
  const wrong = {
    'outputs.tooWarm.value = "yes";': "'string' is not assignable to type 'boolean'",
    "outputs.tooWarm.value = inputs.limit.value;": "'number | undefined' is not assignable to type 'boolean'",
    "inputs.limit.value = 5;": "read-only",
    "inputs.other.value;": "'other' does not exist",
    "outputs.wasReset.emit(1);": "Expected 0 arguments",
    "outputs.said.emit();": "Expected 1 arguments",
    "outputs.said.value = 'x';": "'value' does not exist",
    "calls.limit.onCall(() => {});": "'limit' does not exist",
    "document.title;": "Cannot find name 'document'",
  };
  for (const [code, reason] of Object.entries(wrong)) expect(mistakesIn(code)).toEqual([expect.stringContaining(reason)]);
});

test("a port with a name that cannot be used does not make everything else wrong", () => {
  expect(mistakesIn("inputs.limit.value;", { ...ports, inputs: [...ports.inputs, { name: "not good", valueType: "number@1" }, { name: "limit", valueType: "string@1" }] })).toEqual([]);
});

test("the example that finds low batteries has no mistakes", async () => {
  const { scriptTypes } = await Bun.file(`${import.meta.dir}/../examples/low-batteries.f1.json`).json();
  const [version] = scriptTypes[0].versions;
  expect(mistakesIn(version.code, version)).toEqual([]);
});
