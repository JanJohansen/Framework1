import { afterEach, beforeEach, expect, test } from "bun:test";
import { holdTimers } from "@f1/test-hub";
import { tryAgainAfter } from "../src/plugin-server/passing.ts";
import { connectBrowser, openLink, startTestAudio, until, type RunningAudio } from "./running-audio.ts";

let audio: RunningAudio;
beforeEach(async () => void (audio = await startTestAudio()));
afterEach(() => audio.stop());

const all = "audio/all-browsers";
const membersOf = async (id: string) => ((await audio.value(id, "_members")) as { id: string }[]).map((member) => member.id).toSorted();
const untilMembers = (id: string, ids: string[]) => until(async () => Bun.deepEquals(await membersOf(id), ids));

test("everything that is played in all browsers is heard on the same input of each", async () => {
  const [kitchen, hall] = await Promise.all([connectBrowser(audio.hub, "kitchen"), connectBrowser(audio.hub, "hall")]);
  await untilMembers(all, ["hall/sound", "kitchen/sound"]);
  const format = { audio: "pcm-s16", sampleRate: 44100, channels: 2 };
  const alarm = await openLink(audio.administrator, `${all}:inputs.alarm`, format);
  const music = await openLink(audio.administrator, `${all}:inputs.audio`);
  alarm.play("wake ");
  alarm.play("up", true);
  music.play("la");
  for (const { heard } of [kitchen, hall]) await until(() => heard.alarm === "wake up|" && heard.audio === "la");
  expect(kitchen.formats).toContainEqual(format);
  expect(kitchen.heard.announcement).toBe("");
});

test("it is playing only while something is played, and not while a link is open", async () => {
  const kitchen = await connectBrowser(audio.hub, "kitchen");
  await untilMembers(all, ["kitchen/sound"]);
  const link = await openLink(audio.administrator, `${all}:inputs.announcement`);
  expect(await audio.value(all, "isPlaying")).toBe(false);
  link.play("Dinner");
  await audio.untilIs(all, "isPlaying", true);
  link.play("", true);
  await audio.untilIs(all, "isPlaying", false);
  await until(() => kitchen.heard.announcement === "Dinner|");
  // Also when whoever sends goes away without an end mark.
  link.play("More");
  await audio.untilIs(all, "isPlaying", true);
  link.close();
  await audio.untilIs(all, "isPlaying", false);
  await until(() => kitchen.heard.announcement === "Dinner|More|");
});

test("a browser that connects while something is played hears the rest", async () => {
  const link = await openLink(audio.administrator, `${all}:inputs.audio`);
  link.play("first ");
  await audio.untilIs(all, "isPlaying", true);
  const late = await connectBrowser(audio.hub, "late");
  await untilMembers(all, ["late/sound"]);
  await until(() => {
    if (late.heard.audio === "") link.play("x");
    return late.heard.audio.startsWith("x");
  });
});

test("a group plays only in its members, and is there with them after a restart", async () => {
  const [kitchen, hall] = await Promise.all([connectBrowser(audio.hub, "kitchen"), connectBrowser(audio.hub, "hall")]);
  await untilMembers(all, ["hall/sound", "kitchen/sound"]);
  const group = await audio.make("makeSpeakerGroup", { name: "Upstairs", members: [hall.id] });
  expect(group).toBe("audio/speaker-group/upstairs");
  await audio.restart();
  await until(async () => (await audio.value(group, "_hasAll")) === false && (await audio.object(group)).name === "Upstairs");
  (await openLink(audio.administrator, `${group}:inputs.announcement`)).play("Hello", true);
  await until(() => hall.heard.announcement === "Hello|");
  expect(kitchen.heard.announcement).toBe("");

  await audio.administrator.call(`${group}:calls.change`, { name: "Downstairs", members: [kitchen.id] });
  await untilMembers(group, [kitchen.id]);
  expect((await audio.object(group)).name).toBe("Downstairs");
  (await openLink(audio.administrator, `${group}:inputs.announcement`)).play("Down", true);
  await until(() => kitchen.heard.announcement === "Down|");
  expect(hall.heard.announcement).toBe("Hello|");
});

test("a member that is offline or fails does not disturb the others, and the group says which one it is", async () => {
  const [kitchen, hall, phone] = await Promise.all(["kitchen", "hall", "phone"].map((name) => connectBrowser(audio.hub, name)));
  await untilMembers(all, ["hall/sound", "kitchen/sound", "phone/sound"]);
  const group = await audio.make("makeSpeakerGroup", { name: "Three", members: [kitchen!.id, hall!.id, phone!.id] });
  phone!.f1.close();
  await untilMembers(all, ["hall/sound", "kitchen/sound"]);
  hall!.refusal = "The speaker is broken";
  const timers = holdTimers(tryAgainAfter);
  try {
    const link = await openLink(audio.administrator, `${group}:inputs.announcement`);
    link.play("Dinner");
    await until(() => kitchen!.heard.announcement === "Dinner");
    await until(async () => ((await audio.value(group, "error")) as string[] | undefined)?.length === 2);
    const errors = ((await audio.value(group, "error")) as string[]).toSorted();
    expect(errors).toEqual([expect.stringContaining("Hall, sound: "), "Phone, sound: it is offline"]);

    // It is tried again, and hears the rest.
    hall!.refusal = undefined;
    timers.pass();
    await audio.untilIs(group, "error", ["Phone, sound: it is offline"]);
    link.play(" now", true);
    await until(() => hall!.heard.announcement === " now|");
  } finally {
    timers.release();
  }
  await connectBrowser(audio.hub, "phone");
  await audio.untilIs(group, "error", []);
});

test("only browsers with audio can be members, and nobody changes the group with all of them", async () => {
  const messageOf = (work: Promise<unknown>) => work.then(() => "nothing", ({ message }) => message);
  expect(await messageOf(audio.make("makeSpeakerGroup", { name: "Loop", members: [all] }))).toContain("There is no browser");
  expect(await messageOf(audio.make("makeSpeakerGroup", { name: " " }))).toContain("name");
  expect(await messageOf(audio.administrator.call(`${all}:calls.remove`))).not.toBe("nothing");
  const group = await audio.make("makeSpeakerGroup", { name: "Empty" });
  await audio.administrator.call(`${group}:calls.remove`);
  await until(async () => (await messageOf(audio.administrator.get(group) as Promise<unknown>)) !== "nothing");
});

test("the volume during announcements is a port of the group with all browsers alone, and is kept", async () => {
  const id = "audio/all-browsers";
  await audio.untilIs(id, "announcementVolume", 10);
  await audio.administrator.patch(id, { inputs: { announcementVolume: { value: 35 } } });
  await audio.untilIs(id, "announcementVolume", 35);
  await audio.restart();
  await audio.untilIs(id, "announcementVolume", 35);
  const other = await audio.make("makeSpeakerGroup", { name: "Upstairs" });
  expect(await audio.value(other, "announcementVolume")).toBeUndefined();
});
