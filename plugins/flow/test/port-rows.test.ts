import { expect, test } from "bun:test";
import type { PortView } from "../src/ui/node-view.ts";
import { pairsOf } from "../src/ui/port-rows.ts";

const port = (address: string, label: string): PortView => ({ address, label, side: address.startsWith("outputs.") ? "output" : "input", portType: address.startsWith("calls.") ? "call" : "state" });
const rows = (...ports: PortView[]) => pairsOf(ports).map(({ label, input, output }) => [label, input?.address, output?.address]);

test("an input and an output with the same name share a row, and any other port has its own", () => {
  expect(rows(port("inputs.on", "On"), port("inputs.level", "Level"), port("calls.identify", "Identify"), port("outputs.on", "On"), port("outputs.signal", "Signal strength"))).toEqual([
    ["On", "inputs.on", "outputs.on"],
    ["Level", "inputs.level", undefined],
    ["Identify", "calls.identify", undefined],
    ["Signal strength", undefined, "outputs.signal"],
  ]);
});

test("what the user sees as two names, or what is a call, does not share a row", () => {
  expect(rows(port("inputs.on", "Is on"), port("calls.press", "Press"), port("outputs.on", "On"), port("outputs.press", "Press"))).toHaveLength(4);
});
