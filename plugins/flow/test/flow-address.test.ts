import { expect, test } from "bun:test";
import { cameraAt, seenIn } from "../src/ui/geometry.ts";
import { pathOf, placeIn } from "../src/ui/flow-address.ts";

test("the address of a flow has what is selected, the open tab and what is seen, each only when there is something to say", () => {
  expect(pathOf({ flow: "kitchen", selected: [] })).toBe("kitchen");
  expect(pathOf({ flow: "kitchen", selected: ["n1", "l2"], tab: "about", seen: { x: 120, y: -80, zoom: 0.75 } })).toBe("kitchen:selected=n1,l2:tab=about:seen=120,-80,75");
});

test("a place is read from the address that it is written as", () => {
  for (const path of ["kitchen", "kitchen:selected=n1", "kitchen:tab=node", "kitchen:selected=n1:tab=log:window=large:seen=1,2,50", "kitchen:selected=n1,l2:tab=about:seen=120,-80,75"]) expect(pathOf(placeIn(path))).toBe(path);
});

test("what somebody has written wrong in an address is left out, and the flow opens anyway", () => {
  for (const path of ["kitchen:", "kitchen:seen=1,2", "kitchen:seen=a,b,c", "kitchen:seen=1,2,0", "kitchen:seen=1,2,", "kitchen:selected=", "kitchen:colour=red", "kitchen:window=small"]) expect(placeIn(path)).toEqual({ flow: "kitchen", selected: [] });
});

test("the same middle of the drawing is seen at the same zoom in a window of another size", () => {
  const seen = seenIn({ x: 100, y: 50, zoom: 0.5 }, { width: 1000, height: 600 });
  expect(seen).toEqual({ x: 800, y: 500, zoom: 0.5 });
  const camera = cameraAt(seen, { width: 400, height: 800 });
  expect(seenIn(camera, { width: 400, height: 800 })).toEqual(seen);
  // A zoom that cannot be chosen in the editor either.
  expect(cameraAt({ x: 0, y: 0, zoom: 90 }, { width: 400, height: 800 }).zoom).toBe(2);
});
