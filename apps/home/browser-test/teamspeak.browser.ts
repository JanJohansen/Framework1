// @plugins explorer, teamspeak
import { afterAll, beforeAll, expect, test } from "bun:test";
import { startFakeTeamSpeak, type FakeTeamSpeak } from "@home/teamspeak/fake-teamspeak";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// The TeamSpeak plugin in the Explorer, with a made-up server.

let teamSpeak: FakeTeamSpeak;
let home: TestHome;
let page: Page;

beforeAll(async () => {
  teamSpeak = await startFakeTeamSpeak({
    name: "Friends",
    login: { name: "made-up", password: "made-up" },
    allowsGuests: false,
    channels: [{ id: 1, name: "Lobby" }, { id: 2, name: "Chess" }],
    people: [{ id: 5, name: "Anna", channel: 1 }, { id: 6, name: "Bo", channel: 1 }],
  });
  home = await startTestHome({ teamSpeak });
  page = await home.openAsAdministrator();
});

afterAll(async () => {
  await home?.stop();
  await teamSpeak?.stop();
});

const row = (name: string) => `[...document.querySelectorAll(".object .port")].find((row) => row.querySelector(".name")?.textContent === ${JSON.stringify(name)})?.querySelector(".out").textContent ?? ""`;

test("the server shows how many people are there, their names and the channels, and follows them", async () => {
  await page.goTo(`${home.address}#/explorer/teamspeak/server`);
  await page.waitFor(".object h2", "Friends");
  await page.waitUntil("the number of people", `${row("People")}.includes("2")`);
  for (const name of ["Anna", "Bo"]) expect(await page.evaluate(row("Guests"))).toContain(name);
  for (const name of ["Lobby", "Chess"]) expect(await page.evaluate(row("Channels"))).toContain(name);
  teamSpeak.people = [...teamSpeak.people, { id: 7, name: "Cleo", channel: 2 }];
  teamSpeak.notify("notifycliententerview");
  await page.waitUntil("one more", `${row("People")}.includes("3")`);
  await page.waitUntil("the name of who came last", `${row("Came")}.includes("Cleo")`);
});

test("a channel leads to its server", async () => {
  await page.goTo(`${home.address}#/explorer/teamspeak/channel/2:tab:about`);
  await page.waitFor(".object h2", "Chess");
  await page.click(".object .facts button", "Friends");
  await page.waitFor(".object h2", "Friends");
});
