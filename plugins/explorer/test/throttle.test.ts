import { expect, test } from "bun:test";
import { throttle } from "../src/ui/throttle.ts";

test("many requests in a short time run the update once, after the wait", async () => {
  let runs = 0;
  const update = throttle(() => runs++, 20);
  for (let number = 0; number < 1000; number++) update.request();
  expect(runs).toBe(0);
  await Bun.sleep(60);
  expect(runs).toBe(1);
  update.request();
  await Bun.sleep(60);
  expect(runs).toBe(2);
});

test("a cancelled request does not run, and cancelling twice is harmless", async () => {
  let runs = 0;
  const update = throttle(() => runs++, 20);
  update.request();
  update.cancel();
  update.cancel();
  await Bun.sleep(60);
  expect(runs).toBe(0);
});
