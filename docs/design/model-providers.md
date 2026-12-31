# Model providers

**The main lines are agreed 2026-12-31:** a plugin of its own, and a key that only the provider has. How it is done is to be agreed. The owner asked for objects that have the passwords of the programs with models, such as Unsloth, so that these are not set in each harness.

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

## Who has the key

**Only the provider,** as the owner decided 2026-12-31. Whatever wants to use a model does it through the provider, which adds the key and sends the request on.

- **How it is done is a suggestion:** the plugin has an address on the computer itself, `127.0.0.1`, with a path for each provider and the same interface of OpenAI. Pi and the simple harness are given that address instead of the real one, so little of them changes.
- **Nobody else can use it.** Each harness gets a key from F1 that is only for this, is new each time that F1 starts, and is worth nothing anywhere else.
- **The answer is sent on piece by piece** as it comes, so a model is not slower.
- **When the plugin stops, all agents wait** for it, and F1 starts it again. A request that was being answered then fails, and the agent says so.
- **It is then the one place** that knows what is sent to which provider, so that tokens can be counted there, and a provider in the cloud can be turned off for all at once.

## Choosing a model

- **An agent definition has a list of models in order,** as today, and each says which provider it belongs to: "Qwen4 35B, Unsloth". The next one is used when a provider does not answer, so a list can go from one computer to another.
- **A model without a provider,** as all are that have been saved until now, is looked for at all providers in turn.
- **Work is still only sent to a model that is on the list,** also when there is a provider in the cloud.

## Speech

A provider can have models for speech too, through [the same interface](speech-interface.md). The plugin `speech` shows those that can be used for speaking and hearing among its own. Another F1 is such a provider, but keeps its own setting in Speech at first, since its voices are copied too.

OpenAI's list of models does not say what a model is for. F1 says it about its own, and for others a person chooses it.

## Images

Unsloth has models for images too, as the owner saw 2026-12-31. They come later, and a provider can have them then.

## When it comes

The address that is set in a harness is moved by itself. The key cannot be, since only its owner can read it, so it is typed once more.
