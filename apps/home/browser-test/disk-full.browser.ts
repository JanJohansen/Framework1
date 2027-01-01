// @plugins dashboard
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// Every user sees a red header above everything while the disk is full.
let home: TestHome;
let other: Client;
let owner: Page;
let guest: Page;
let isFull = false;

beforeAll(async () => {
  const disk = {
    freeBytes: async () => (isFull ? 0 : 50e9),
    beforeSaving() {
      if (isFull) throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
    },
  };
  home = await startTestHome({ disk });
  other = await home.connectAdministrator();
  owner = await home.openAsAdministrator();
  await waitForEntries(owner, 6);
  guest = await home.openPage();
  await guest.waitFor("h1", "Waiting for approval");
  await other.call(`client/${await guest.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await guest.waitFor("nav a", "Dashboards");
});
afterAll(async () => {
  isFull = false;
  await home?.stop();
});

interface Place {
  top: number;
  bottom: number;
  width: number;
}

async function expectHeaderAbove(page: Page) {
  await page.waitFor(".disk-full", "Changes cannot be saved");
  const { header, frame, height, width } = (await page.evaluate(`(() => {
    const place = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { header: place(".disk-full"), frame: place(".frame"), height: innerHeight, width: innerWidth };
  })()`)) as { header: Place; frame: Place; height: number; width: number };
  expect([header.top, header.width]).toEqual([0, width]);
  expect(frame.top).toBeCloseTo(header.bottom, 0);
  // The footer is not pushed out of the window.
  expect(frame.bottom).toBeCloseTo(height, 0);
}

test("every user sees the header above everything, also on a page that is opened while the disk is full", async () => {
  expect(await owner.evaluate(`document.querySelector(".disk-full")`)).toBeNull();
  isFull = true;
  for (const page of [owner, guest]) {
    await expectHeaderAbove(page);
    await page.reload();
    await page.waitFor("nav a", "Dashboards");
    await expectHeaderAbove(page);
  }
  // Only administrators can do something about it.
  await owner.waitFor(".popups", "The disk is full");
  expect(await guest.evaluate(`document.querySelectorAll(".popups > .notification").length`)).toBe(0);
});

test("it goes away by itself, and is there on a dashboard in full screen", async () => {
  isFull = false;
  for (const page of [owner, guest]) await page.waitUntilGone(".disk-full");
  const id = (await other.call("dashboard/dashboards:calls.create", { name: "Wall", layout: { screen: "tablet", columns: 32, cards: [] } } as never)) as string;
  await guest.goTo(`${home.address}/#/${id}:full`);
  await guest.reload();
  await guest.waitFor(".frame.full");
  isFull = true;
  await expectHeaderAbove(guest);
});
