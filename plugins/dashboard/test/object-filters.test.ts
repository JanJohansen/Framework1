import { expect, test } from "bun:test";
import type { GroupFind } from "../src/types/layout.ts";
import { chosenOf, findFrom } from "../src/ui/object-filters.ts";

// The filters beside a dashboard are the same as everywhere, and what is chosen in them is what a group finds.
test("what a group finds is what is chosen in the filters, and back again", () => {
  const find: GroupFind = { type: "light@1", owner: "hue", tags: { room: "Kitchen", type: "Ceiling" } };
  const chosen = chosenOf(find);
  expect(chosen).toEqual({ type: ["light@1"], owner: ["hue"], "tag:room": ["Kitchen"], "tag:type": ["Ceiling"] });
  expect(findFrom(chosen, {})).toEqual(find);
  expect(chosenOf({})).toEqual({});
  expect(findFrom({}, find)).toEqual({});
});

test("a flow that is chosen leaves the owner out, and one can be chosen afterwards", () => {
  expect(findFrom({ owner: ["hue"], flow: ["flow/heating"] }, { owner: "hue" })).toEqual({ flow: "flow/heating" });
  expect(findFrom({ owner: ["hue"], flow: ["flow/heating"] }, { flow: "flow/heating" })).toEqual({ owner: "hue", flow: "flow/heating" });
});
