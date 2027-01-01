import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { join } from "node:path";
import { createPythonServer, type Answer, type PythonServer } from "../src/plugin-server/python-server.ts";
import { until } from "./running-speech.ts";

// How the plugin talks to the programs with the models.
const servers: PythonServer[] = [];
const [output, errorOutput] = [spyOn(console, "log").mockImplementation(() => {}), spyOn(console, "error").mockImplementation(() => {})];
const written = (to: typeof output) => to.mock.calls.flat().join("\n");
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.end()));
  for (const each of [output, errorOutput]) each.mockClear();
});
afterAll(() => [output, errorOutput].forEach((each) => each.mockRestore()));
let ended = 0;
function start(command: string[]) {
  ended = 0;
  const server = createPythonServer({ command, onEnded: () => ended++ });
  servers.push(server);
  return server;
}
const madeUp = () => start([process.execPath, join(import.meta.dir, "made-up-server.ts")]);
async function all(answers: AsyncIterable<Answer>): Promise<Answer[]> {
  const got: Answer[] = [];
  for await (const answer of answers) got.push(answer);
  return got;
}
const failure = (answers: AsyncIterable<Answer>) => all(answers).then(() => "nothing", (error: Error) => error.message);

test("a request gets its answers in order, also when several are asked at once", async () => {
  const server = madeUp();
  await all(server.ask({ do: "load", model: "voxcpm" }));
  const say = async (text: string) => (await all(server.ask({ do: "speak", model: "voxcpm", text }))).map(({ data }) => data.length);
  expect(await Promise.all([say("ab"), say("abcd")])).toEqual([[48, 48], [96, 96]]);
});

test("bytes that look like lines and are longer than a piece of the pipe arrive as they were", async () => {
  const data = new Uint8Array(2_000_000).map((_, place) => (place % 7 === 0 ? 10 : place));
  const [answer] = await all(madeUp().ask({ do: "clean", sampleRate: 48000 }, data));
  expect(answer!.sampleRate).toBe(24000);
  expect(Bun.hash(answer!.data)).toBe(Bun.hash(data.subarray(0, 1_000_000)));
});

test("what the program says is wrong is told, and the next request works", async () => {
  const server = madeUp();
  await all(server.ask({ do: "load", model: "voxcpm" }));
  expect(await failure(server.ask({ do: "speak", model: "voxcpm", text: "fail" }))).toBe("There is no room on the graphics card");
  expect(await all(server.ask({ do: "speak", model: "voxcpm", text: "ab" }))).toHaveLength(2);
});

test("a program that ends by itself says why, and is started again by the next request", async () => {
  const server = madeUp();
  await all(server.ask({ do: "load", model: "voxcpm" }));
  expect(await failure(server.ask({ do: "speak", model: "voxcpm", text: "crash" }))).toBe("The program with the models has ended (exit code 3): Something is very wrong");
  expect(ended).toBe(1);
  expect(written(errorOutput)).toBe("The program with the models has ended (exit code 3): Something is very wrong");
  expect(await failure(server.ask({ do: "speak", model: "voxcpm", text: "ab" }))).toBe("It is not loaded");
});

test("a request that nobody wants any more is cancelled", async () => {
  const server = madeUp();
  await all(server.ask({ do: "load", model: "voxcpm" }));
  const control = new AbortController();
  const got: Answer[] = [];
  const asked = (async () => {
    for await (const answer of server.ask({ do: "speak", model: "voxcpm", text: "wait" }, undefined, control.signal)) {
      got.push(answer);
      control.abort(new Error("It was stopped"));
    }
  })();
  expect(await asked.then(() => "", (error: Error) => error.message)).toBe("It was stopped");
  expect(got).toHaveLength(1);
});

test("a program that is not there is told", async () => {
  expect(await failure(start(["there-is-no-such-program"]).ask({ do: "load" }))).not.toBe("nothing");
});

// The real program, with models that need no packages. It is left out where there is no Python.
const python = Bun.which("python") ?? Bun.which("python3");
test.skipIf(!python)("the real program answers, keeps its output for the answers, and can be interrupted", async () => {
  const server = start([python!, "-I", join(import.meta.dir, "..", "python", "server.py"), join(import.meta.dir, "made_up_models.py"), "a folder", JSON.stringify({ x: { engine: "made-up" } })]);
  await all(server.ask({ do: "load", model: "x" }));
  const [heard] = await all(server.ask({ do: "hear" }, new Uint8Array(1234)));
  expect(heard!.text).toBe("1234 bytes in a folder");
  const [cleaned] = await all(server.ask({ do: "clean", sampleRate: 8000 }, new Uint8Array([10, 2, 3])));
  expect([...cleaned!.data]).toEqual([3, 2, 10]);
  expect(await failure(server.ask({ do: "unload", model: "x" }))).toBe("x does not let go");
  expect(await failure(server.ask({ do: "dance" }))).toContain("dance");
  // It would go on for ever.
  for await (const { sampleRate } of server.ask({ do: "speak" })) {
    expect(sampleRate).toBe(24000);
    break;
  }
  expect((await all(server.ask({ do: "hear" }, new Uint8Array(2))))[0]!.text).toBe("2 bytes in a folder");
});

test.skipIf(!python)("what a library writes is no error in the log, and a request that fails is one, with where it failed", async () => {
  const server = start([python!, "-I", join(import.meta.dir, "..", "python", "server.py"), join(import.meta.dir, "made_up_models.py"), "a folder", JSON.stringify({ x: { engine: "made-up" } })]);
  await all(server.ask({ do: "load", model: "x" }));
  await until(() => written(output).includes("Loading x made-up") && written(output).includes("Loading weights: 100%"));
  expect(written(errorOutput)).toBe("");
  expect(await failure(server.ask({ do: "unload", model: "x" }))).toBe("x does not let go");
  expect(written(errorOutput)).toContain("made_up_models.py");
  expect(written(errorOutput)).toContain("RuntimeError: x does not let go");
  expect(written(output)).not.toContain("does not let go");
});
