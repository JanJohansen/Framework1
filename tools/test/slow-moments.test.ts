import { expect, test } from "bun:test";
import { findSlow } from "../slow-moments.ts";

test("what took long is told with how long it took, and the rest is not", () => {
  let now = 0;
  const lasting = (time: number) => () => void (now += time);
  const found = findSlow({ "the mouse": lasting(3), "the screen": lasting(812.4), "the taskbar": lasting(199), "the window in front": () => (lasting(200)(), () => "Code.exe") }, () => now);
  expect(found).toEqual(["the screen took 812 ms", "the window in front (Code.exe) took 200 ms"]);
});
