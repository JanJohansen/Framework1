import { expect, test } from "bun:test";
import { titleOfObject } from "@f1/sdk";

test("an object is called by its name, a browser without one by what it says about itself, and anything else by its ID", () => {
  expect(titleOfObject({ id: "hue/lamp", name: "Lamp", description: "A lamp" })).toBe("Lamp");
  expect(titleOfObject({ id: "hue/lamp", description: "A lamp" })).toBe("hue/lamp");
  expect(titleOfObject({ id: "client/browser-2216", description: "Windows, Edge" })).toBe("Windows, Edge");
  expect(titleOfObject({ id: "client/browser-2216", name: "Kitchen tablet", description: "Windows, Edge" })).toBe("Kitchen tablet");
  expect(titleOfObject({ id: "client/browser-2216" })).toBe("client/browser-2216");
});
