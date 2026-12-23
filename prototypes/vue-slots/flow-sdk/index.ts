import { defineTemplate } from "@proto/sdk";
export { TemplatePart } from "@proto/sdk";
export const { template: NodeTemplate, implement: provideNodeTemplate } = defineTemplate("flow.node@1");
export const { template: NodePort, implement: providePort } = defineTemplate("flow.port@1");
