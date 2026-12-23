import { defineType } from "@f1/sdk";

/** Says that the object comes from an entity in Home Assistant. */
export const entity = defineType({
  name: "home-assistant.entity@1",
  description: "Something in Home Assistant that has a state",
});
