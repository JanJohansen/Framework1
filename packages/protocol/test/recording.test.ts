import { expect, test } from "bun:test";
import { recordingDecision, type RecordingSources } from "../src/index.ts";

test("the most specific choice decides, and it is known who made it", () => {
  const ofTypes: RecordingSources["ofTypes"] = [
    { type: "lamp@1", choices: undefined },
    { type: "light@1", choices: { all: false } },
    { type: "dimmable@1", choices: { all: true, "outputs.on": true } },
  ];
  const decide = (ofObject: Record<string, boolean> | undefined, types = ofTypes, suggested: boolean | undefined = true) => recordingDecision("on", { ofObject, ofTypes: types, suggested });
  expect(decide({ all: true, "outputs.on": false })).toEqual({ isRecorded: false, by: "output" });
  expect(decide({ all: true, "outputs.level": false })).toEqual({ isRecorded: true, by: "object" });
  // One for the output comes before one for all, whatever the order of the types is.
  expect(decide(undefined)).toEqual({ isRecorded: true, by: "type", type: "dimmable@1" });
  expect(decide({}, ofTypes.slice(0, 2))).toEqual({ isRecorded: false, by: "type", type: "light@1" });
  expect(decide({}, [])).toEqual({ isRecorded: true, by: "plugin" });
  expect(recordingDecision("on", { ofObject: undefined, ofTypes: [], suggested: undefined })).toEqual({ isRecorded: false, by: "nobody" });
});
