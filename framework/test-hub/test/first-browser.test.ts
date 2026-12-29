import { afterEach, beforeEach, expect, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, startWaiting } from "./approving.ts";
import { openRawClient, type RawClient } from "./raw-client.ts";

/** What F1 has written in the terminal. */
let codes: string[];
let hub: TestHub;

beforeEach(async () => {
  codes = [];
  hub = await startTestHub({ approveAll: false, showAdministratorCode: (code) => codes.push(code) });
});

afterEach(async () => {
  await hub.stop();
});

/** Says hello as a page of a browser does, and is finished when the hub has answered. */
async function openPage(name: string): Promise<{ page: RawClient; answer: unknown }> {
  const page = await openRawClient(hub.url, hub.url.replace("ws://", "http://"));
  page.send(helloOf(name));
  return { page, answer: await page.next() };
}

function helloOf(name: string, adminCode?: string) {
  return { op: "hello", protocol: [1], name, secret: `secret of ${name}`, adminCode };
}

test("the first browser that waits makes F1 show an administrator code, which lets it in", async () => {
  const { page, answer } = await openPage("browser-1");
  expect(answer).toMatchObject({ op: "waiting" });
  expect(codes).toHaveLength(1);
  page.send(helloOf("browser-1", codes[0]));
  expect(await page.next()).toMatchObject({ op: "welcome" });

  await openPage("browser-2");
  expect(codes).toHaveLength(1);
});

test("other browsers and pages that are loaded again do not replace a code that can still be used", async () => {
  const { page } = await openPage("browser-1");
  page.close();
  await openPage("browser-1");
  await openPage("browser-2");
  expect(codes).toHaveLength(1);
});

test("a new code is shown when the last one has been spoiled by wrong attempts", async () => {
  const { page } = await openPage("browser-1");
  for (let attempt = 0; attempt < 10; attempt++) {
    page.send(helloOf("browser-1", "0000-0000"));
    expect(await page.next()).toMatchObject({ op: "error" });
  }
  await openPage("browser-2");
  expect(codes).toHaveLength(2);
});

test("a program that waits shows no code, and one that is an administrator cannot let in a browser, so the browser does", async () => {
  await startWaiting(hub, "sensor");
  await connectAdministrator(hub, "agent");
  expect(codes).toHaveLength(0);
  await openPage("browser-1");
  expect(codes).toHaveLength(1);
});

test("browsers that begin to wait at the same time share one code", async () => {
  await Promise.all(["browser-1", "browser-2", "browser-3"].map(openPage));
  expect(codes).toHaveLength(1);
});
