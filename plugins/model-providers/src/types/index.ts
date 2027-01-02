import { defineType } from "@f1/sdk";
import { modelProviderType } from "@f1/model-providers-sdk/models";

const shortText = { type: "string@1", maxLength: 200 } as const;
const texts = { type: "list@1", items: "string@1" } as const;

/** A program or a service with AI models. Each one has the ID `model-providers/` and its key, such as `model-providers/unsloth`. */
export const providerType = defineType({
  name: modelProviderType,
  names: { one: "Model provider", several: "Model providers" },
  description: "A program or a service that has AI models and answers requests to them, such as Unsloth",
  config: {
    address: { valueType: "string@1", name: "Address", description: "It has the interface of OpenAI, and the address ends with /v1" },
    key: { valueType: "string@1", secret: true, name: "Key", description: "An API key, if it needs one. Unsloth needs it to load another model than the one that is loaded" },
    isOn: { valueType: "boolean@1", default: true, name: "On", description: "Nothing is sent to it while it is off" },
    isUsedUnchosen: { valueType: "boolean@1", default: false, name: "Use without being chosen", description: "Also for agents that have chosen no model or no model provider. Leave it off for a service in the cloud" },
  },
  outputs: {
    isReachable: { portType: "state", valueType: "boolean@1", name: "Reachable", description: "Whether it answered the last time that it was asked for its models" },
    models: { portType: "state", valueType: texts, name: "Models", description: "Those that it has, the loaded ones first" },
    isKeyMissing: { portType: "state", valueType: "boolean@1", name: "Key missing", description: "It had a key where its address was set before, which must be set again", group: "setting" },
  },
  calls: {
    look: { name: "Look again", description: "Asks it again for its models" },
    rename: { name: "Rename", description: "Agents keep using it", accessLevel: "administer", arguments: { name: { valueType: shortText } } },
    remove: { name: "Remove", description: "Agents that have chosen its models cannot use them any more", accessLevel: "administer" },
  },
});

/** The one object that adds model providers and gives connections to them. */
export const proxyType = defineType({
  name: "model-providers.proxy@1",
  names: { one: "Model proxy" },
  isSystem: true,
  description: "Sends requests to the model providers and adds their keys, so that nobody else has them",
  outputs: {
    run: { portType: "state", valueType: "string@1", name: "Run", description: "Another one each time that the plugin has started. A connection from before is then not valid" },
    models: { portType: "state", valueType: texts, name: "Models", description: "Those of all model providers, in the order in which they are used" },
    order: { portType: "state", valueType: texts, name: "Order", description: "The IDs of the model providers, in the order in which they are tried" },
    moved: { portType: "state", valueType: texts, name: "Moved", description: "The plugins whose own address has become a model provider" },
  },
  calls: {
    create: { name: "Add a model provider", description: "Returns its ID", accessLevel: "administer", arguments: { name: { valueType: shortText }, address: { valueType: "string@1" } }, result: "string@1" },
    setOrder: { name: "Set the order", description: "In which the model providers are tried", accessLevel: "administer", arguments: { order: { valueType: texts, description: "The ID of each model provider once" } } },
    look: { name: "Look again", description: "Asks all model providers again for their models" },
    connect: { name: "Get a connection", description: "Returns the address of the proxy on this computer and a temporary key. Both are valid until the plugin stops", accessLevel: "change", result: "json@1" },
    adopt: { name: "Move an address", description: "For a plugin that had an address of its own. It becomes a model provider, once for each plugin", accessLevel: "change", arguments: { address: { valueType: "string@1" }, hadKey: { valueType: "boolean@1" } } },
  },
});
