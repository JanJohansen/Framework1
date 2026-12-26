import { expect, test } from "bun:test";
import { mostShown, pathOf, placeIn, usualRecording, type HistoryPlace } from "../src/ui/address.ts";
import { namedLengths } from "../src/ui/period.ts";

test("nothing in the address is the browser with nothing in it, for a day that ends now", () => {
  expect(placeIn(undefined)).toEqual({ part: "browse", shown: [], period: { length: namedLengths.day } });
  expect(pathOf(placeIn(undefined))).toBe("browse");
});

test("every place comes back from its address", () => {
  const places: HistoryPlace[] = [
    { part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }, { object: "a/b.c:d,e=f%", output: "temperature" }], period: { length: namedLengths.week } },
    { part: "browse", shown: [], period: { length: 5_400_000, to: 1_700_000_000_000 } },
    { part: "browse", shown: [], period: { length: namedLengths.day }, logsNumbers: true },
    { part: "recording", open: "hue/lamp-3", search: "bed room, 50%", room: "Living: room", type: "lamp@1", which: "gone", order: "end" },
    usualRecording,
    { part: "policies" },
  ];
  for (const place of places) expect(placeIn(pathOf(place))).toEqual(place);
});

test("an address can be read by a person", () => {
  expect(pathOf({ part: "browse", shown: [{ object: "hue/lamp-3", output: "on" }], period: { length: namedLengths.week } })).toBe("browse:show=hue/lamp-3.on:last=week");
  expect(pathOf({ ...usualRecording, search: "kitchen" })).toBe("recording:search=kitchen");
});

test("what cannot be understood is ignored, and so is what is there twice or is too much", () => {
  expect(placeIn("nonsense:last=never:to=soon:show=no-output,hue/lamp.on,hue/lamp.on,%E0%A4%A")).toEqual({ part: "browse", shown: [{ object: "hue/lamp", output: "on" }], period: { length: namedLengths.day } });
  expect(placeIn("recording:which=x:order=y")).toEqual(usualRecording);
  const many = Array.from({ length: 12 }, (_, index) => `hue/lamp-${index}.on`).join(",");
  expect(placeIn(`browse:show=${many}`)).toMatchObject({ shown: { length: mostShown } });
});
