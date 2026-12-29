import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, defineValueType, type Client, type F1Error } from "@f1/sdk";
import { light } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";

const colorName = defineValueType({ name: "acme.color@1", valueType: { type: "enum@1", choices: [{ value: "red" }, { value: "blue" }] } });

const signal = defineType({
  name: "acme.signal@1",
  calls: {
    blink: {
      description: "Turns it on and off",
      arguments: {
        times: { valueType: { type: "number@1", min: 1, max: 10 }, description: "How many times" },
        color: { valueType: colorName, optional: true },
      },
      result: "string@1",
    },
    reset: {},
  },
});

const blink = "acme/signal-1:calls.blink";

let hub: TestHub;
let plugin: Client;
let browser: Client;
let errors: { code: string; message: string; address: string | undefined }[];
/** The arguments that have reached a function. */
let given: unknown[];

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("acme");
  browser = await hub.connect("browser-1");
  errors = [];
  given = [];
  plugin.onError(({ code, message }: F1Error, { address }) => errors.push({ code, message, address }));
});

afterEach(async () => {
  await hub.stop();
});

async function announceSignal() {
  plugin.announce("signal-1", {
    type: [signal],
    onCall: {
      blink: ({ times, color = "red", ...others }) => {
        given.push({ times, color, ...others });
        return `${color} ${times.toFixed(0)}`;
      },
      reset: () => "not a part of the description",
    },
  });
  await settle(plugin);
  expect(errors).toEqual([]);
}

test("a type tells which arguments a call has and what it returns", async () => {
  await announceSignal();
  expect(await browser.get("type/acme.signal@1:definition")).toEqual({
    calls: {
      blink: {
        description: "Turns it on and off",
        arguments: {
          times: { valueType: { type: "number@1", min: 1, max: 10 }, description: "How many times" },
          color: { valueType: "acme.color@1", optional: true },
        },
        result: "string@1",
      },
      reset: {},
    },
  });
  expect(await browser.get("value-type/acme.color@1:type")).toEqual(["value-type@1"]);
  expect(await browser.call(blink, { times: 3, color: "blue" })).toBe("blue 3");
});

test("an optional argument can be left out, and those of F1 itself are always allowed", async () => {
  await announceSignal();
  expect(await browser.call(blink, { times: 3, f1Timeout: 5000 })).toBe("red 3");
  expect(given).toEqual([{ times: 3, color: "red", f1Timeout: 5000 }]);
});

test("arguments that do not fit are refused before the function runs, and the text names the argument", async () => {
  await announceSignal();
  const wrong = [
    [{}, '"times" is missing'],
    [{ color: "blue" }, '"times" is missing'],
    [{ times: 3, tmies: 4 }, '"tmies" is not an argument of this call'],
    [{ times: "3" }, 'times: "3" is not a number'],
    [{ times: 11 }, "times: 11 is above the highest value, 10"],
    [{ times: 3, color: "green" }, 'color: "green" is not one of the choices: red, blue'],
  ] as const;
  for (const [args, text] of wrong) expect(await expectError(browser.call(blink, args), "invalid")).toBe(text);
  await expectError(browser.call("acme/signal-1:calls.reset", { hard: true }), "invalid");
  expect(given).toEqual([]);
});

test("a call that has no result in its description gives null, whatever the function returns", async () => {
  await announceSignal();
  expect(await browser.call("acme/signal-1:calls.reset")).toBeNull();
});

test("a single object can describe calls too, and one that nothing describes still works", async () => {
  plugin.announce("dial", {
    type: ["dial@1"],
    definition: { calls: { turn: { arguments: { to: { valueType: "number@1" } } } } },
    onCall: { turn: ({ to }) => void given.push(to.toFixed(1)), other: (args: unknown) => args },
  });
  await settle(plugin);
  await browser.call("acme/dial:calls.turn", { to: 5 });
  await expectError(browser.call("acme/dial:calls.turn", { to: "5" }), "invalid");
  expect(given).toEqual(["5.0"]);
  expect(await browser.call("acme/dial:calls.other", { anything: true })).toEqual({ anything: true });
});

test("two different descriptions of one call are refused, and two that mean the same are not", async () => {
  const same = { calls: { blink: { arguments: { times: { valueType: { type: "number@1" }, optional: false } }, result: { type: "string@1" } } } } as const;
  const first = defineType({ name: "acme.first@1", calls: { blink: { arguments: { times: { valueType: "number@1" } }, result: "string@1" } } });
  plugin.announce("fine", { type: [first], definition: same });
  await settle(plugin);
  expect(errors).toEqual([]);

  const different = [
    { arguments: { times: { valueType: "string@1" } }, result: "string@1" },
    { arguments: { times: { valueType: "number@1", optional: true } }, result: "string@1" },
    { arguments: { times: { valueType: "number@1" }, color: { valueType: "string@1" } }, result: "string@1" },
    { arguments: { times: { valueType: "number@1" } } },
  ] as const;
  for (const blinking of different) plugin.announce("wrong", { type: [first], definition: { calls: { blink: blinking } } });
  await settle(plugin);
  expect(errors).toHaveLength(different.length);
  for (const { code, message } of errors) {
    expect(code).toBe("conflict");
    expect(message).toContain('call "blink"');
  }
});

test("a type that exists without calls gets them, and another plugin cannot change what they mean", async () => {
  plugin.announce("lamp", { type: [light] });
  const older = defineType({ name: "signal@1" });
  const newer = defineType({ name: "signal@1", calls: { blink: { arguments: { times: { valueType: "number@1" } } } } });
  const other = defineType({ name: "signal@1", calls: { blink: { arguments: { times: { valueType: "string@1" } } } } });
  plugin.announce("a", { type: [older] });
  plugin.announce("b", { type: [newer] });
  await settle(plugin);
  expect(await browser.get("type/signal@1:definition.calls.blink")).toEqual({ arguments: { times: { valueType: "number@1" } } });
  plugin.announce("c", { type: [other] });
  await settle(plugin);
  expect(errors[0]).toMatchObject({ code: "conflict", address: "type/signal@1", message: expect.stringContaining('call "blink"') });
});

test("a description with the wrong form is refused", async () => {
  const client = await connectRawClient(hub.url, "raw");
  const wrong = [
    [true, "calls"],
    [{ blink: true }, "blink"],
    [{ blink: { description: 5 } }, "description"],
    [{ blink: { arguments: [] } }, "arguments"],
    [{ blink: { arguments: { times: {} } } }, "times"],
    [{ blink: { arguments: { times: { valueType: "number" } } } }, "times"],
    [{ blink: { arguments: { times: { valueType: "number@1", optional: "yes" } } } }, "times"],
    [{ blink: { arguments: { f1Times: { valueType: "number@1" } } } }, "f1"],
    [{ blink: { result: "number" } }, "result"],
  ] as const;
  for (const [calls, text] of wrong) {
    client.send({ op: "set", request: 1, address: "type/raw.signal@1", data: { type: ["type@1"], definition: { calls } } });
    expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining(text) } });
  }
});
