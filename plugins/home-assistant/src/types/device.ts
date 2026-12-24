import { defineType } from "@f1/sdk";

/** Says that the object comes from a device in Home Assistant, which one or more entities belong to. */
export const device = defineType({
  name: "home-assistant.device@1",
  description: "Something physical, or a service, that Home Assistant knows",
  outputs: {
    available: { portType: "state", valueType: "boolean@1", description: "Whether Home Assistant can reach the device" },
  },
});
