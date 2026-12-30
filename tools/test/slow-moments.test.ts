import { expect, test } from "bun:test";
import { findSlow } from "../slow-moments.ts";

test("what took long is told with how long it took, and the rest is not", () => {
  let now = 0;
  const lasting = (time: number) => () => void (now += time);
  const found = findSlow({ "the mouse": lasting(3), "the screen": lasting(812.4), "the taskbar": lasting(199), "waking up": lasting(200) }, () => now);
  expect(found).toEqual(["the screen took 812 ms", "waking up took 200 ms"]);
});
