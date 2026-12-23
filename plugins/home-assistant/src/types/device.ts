import { defineType } from "@f1/sdk";

/** Says that the object comes from a device in Home Assistant, which one or more entities belong to. */
export const device = defineType({
  name: "home-assistant.device@1",
  description: "Something physical, or a service, that Home Assistant knows",
  outputs: {
    manufacturer: { portType: "state", valueType: "string@1", description: "Who made it" },
    model: { portType: "state", valueType: "string@1", description: "What the manufacturer calls it" },
    softwareVersion: { portType: "state", valueType: "string@1", description: "The version of its software" },
  },
});
