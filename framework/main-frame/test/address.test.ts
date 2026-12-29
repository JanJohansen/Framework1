import { expect, test } from "bun:test";
import { addressOf, readAddress } from "../src/loader/address.ts";

test("the address of a view has the plugin, and the rest as it is, slashes included", () => {
  expect(addressOf("lamps")).toBe("#/lamps");
  expect(addressOf("lamps", "home-assistant/light.reading_lamp")).toBe("#/lamps/home-assistant/light.reading_lamp");
  expect(readAddress("#/lamps")).toEqual({ plugin: "lamps", path: undefined });
  expect(readAddress("#/lamps/home-assistant/light.reading_lamp")).toEqual({ plugin: "lamps", path: "home-assistant/light.reading_lamp" });
});

test("the marks that views put between the parts of a path can be read in the address", () => {
  expect(addressOf("flow", "kitchen:selected=n1,n2:seen=10,-20,75")).toBe("#/flow/kitchen:selected=n1,n2:seen=10,-20,75");
});

test("everything that is put in an address comes out again", () => {
  for (const path of ["a b", "50% off", "#1?x=y&z", "stue/lampe æøå", "a//b", "/a/", "%2F", "%3A", "a:b=c,d", "/"]) {
    expect(readAddress(addressOf("lamps", path))).toEqual({ plugin: "lamps", path });
  }
});

test("an address without a plugin leads nowhere, and one that somebody has written by hand does not fail", () => {
  for (const nothing of ["", "#", "#/", "#lamps", "#//lamps"]) expect(readAddress(nothing)).toBeUndefined();
  expect(readAddress("#/lamps/")).toEqual({ plugin: "lamps", path: undefined });
  expect(readAddress("#/lamps/50%")).toEqual({ plugin: "lamps", path: "50%" });
});
