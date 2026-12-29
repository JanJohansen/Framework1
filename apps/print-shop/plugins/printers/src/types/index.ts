import { defineType } from "@f1/sdk";

const count = { type: "number@1", min: 0 } as const;

/** A printer with pages that wait for it. */
export const printer = defineType({
  name: "printers.printer@1",
  names: { one: "Printer", several: "Printers" },
  description: "A printer in the shop",
  inputs: { open: { portType: "state", valueType: "boolean@1", name: "Open", description: "Whether it prints what is waiting" } },
  outputs: {
    open: { portType: "state", valueType: "boolean@1", name: "Open", description: "Whether it prints what is waiting", recording: true },
    waiting: { portType: "state", valueType: count, name: "Waiting", description: "How many pages wait to be printed", recording: true },
    printed: { portType: "state", valueType: count, name: "Printed", description: "How many pages it has printed since it was started", recording: true },
  },
  calls: {
    print: {
      name: "Print",
      description: "Puts pages in the queue",
      arguments: { pages: { valueType: { type: "number@1", min: 1, max: 1000, step: 1 }, default: 10, name: "Pages", description: "How many" } },
    },
  },
});
