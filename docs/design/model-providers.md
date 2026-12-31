# Model providers

**This is a suggestion, and is to be agreed with the owner,** who asked 2026-12-31 for objects that have the passwords of the programs with models, such as Unsloth, so that these are not set in each harness.

Today the plugins `simple-harness` and `pi` each have an address and a key of their own, which are nearly always the same two. A **model provider** is a program or a service that has models and is asked for them, with its address and its key. It is set up once, and everything that uses models chooses among those of all providers.

## What it is

- **A plugin of its own, `model-providers`,** which is generic, so that Agents 1 and Home 1 both have it. Pi and the simple harness go on as two plugins, and lose their settings.
- **Each provider is an object** that an administrator adds, names and removes, such as `model-providers/unsloth`.

| Part | Contains |
| --- | --- |
| Settings | Address, such as `http://127.0.0.1:8888/v1`, and key, which is secret |
| Outputs | Whether it can be reached and otherwise why not, and its models, the loaded ones first |
| Calls | Look again, and remove |

- **It has the interface of OpenAI,** as Unsloth, LM Studio, Ollama and most services in the cloud do. Another interface can be added as a type of provider when it is needed.
- **It is set up on one page,** Model providers, which tells at once whether the address and the key work.

## Who gets the key

- **The harness gets the address and the key from the provider,** with a call that only plugins may use, and never a browser, an agent or another client. Each model is then asked directly, as today.
- The alternative is that everything goes through the plugin, which would keep the key to itself. It is safer when a harness is not trusted, but every word of every agent then takes a detour, and all agents stop when that plugin does. The harnesses belong to F1 and have the key already today, so it is not suggested.

## Choosing a model

- **An agent definition has a list of models in order,** as today, and each says which provider it belongs to: "Qwen4 35B, Unsloth". The next one is used when a provider does not answer, so a list can go from one computer to another.
- **A model without a provider,** as all are that have been saved until now, is looked for at all providers in turn.
- **Work is still only sent to a model that is on the list,** also when there is a provider in the cloud.

## Speech

A provider can have models for speech too, through [the same interface](speech-interface.md). The plugin `speech` shows those that can be used for speaking and hearing among its own. Another F1 is such a provider, but keeps its own setting in Speech at first, since its voices are copied too.

OpenAI's list of models does not say what a model is for. F1 says it about its own, and for others a person chooses it.

## When it comes

The address that is set in a harness is moved by itself. The key cannot be, since only its owner can read it, so it is typed once more.
