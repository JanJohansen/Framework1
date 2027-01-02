import { defineType, type Client, type LiveObject } from "@f1/sdk";

const usageType = defineType({
  name: "orchestrator.usage@1",
  names: { one: "Tokens of today" },
  isSystem: true,
  description: "How much all teams have used together",
  outputs: {
    tokens: { portType: "state", valueType: "number@1", name: "Tokens", description: "In and out together, since midnight" },
    day: { portType: "state", valueType: "date@1", name: "Day", description: "The day that they are of" },
  },
});

/** How many tokens the teams have used today. Get it with `startUsage`. */
export interface Usage {
  add(tokens: number): void;
  today(): number;
}

export function startUsage(f1: Client, saved: ReadonlyMap<string, LiveObject>, now: () => Date = () => new Date()): Usage {
  const outputs = saved.get(`${f1.name}/usage`)?.outputs;
  let day = (outputs?.day?.value as string | undefined) ?? dayOf(now());
  let tokens = (outputs?.tokens?.value as number | undefined) ?? 0;
  const object = f1.announce("usage", { type: [usageType], name: "Tokens of today", persist: true, outputs: { tokens: { value: tokens }, day: { value: day } } });
  function today() {
    if (day !== dayOf(now())) [day, tokens] = [dayOf(now()), 0];
    return tokens;
  }
  return {
    today,
    add(more) {
      tokens = today() + more;
      object.patch({ outputs: { tokens: { value: tokens }, day: { value: day } } });
    },
  };
}

const dayOf = (moment: Date) => [moment.getFullYear(), moment.getMonth() + 1, moment.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
