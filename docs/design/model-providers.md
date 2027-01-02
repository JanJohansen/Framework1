# Model providers

**Agreed, and built 2027-01-02.** The main lines 2026-12-31: a plugin of its own, and a key that only the provider has. How a harness reaches it 2027-01-02: [A](#who-has-the-key). The owner asked for objects that have the passwords of the programs with models, such as Unsloth, so that these are not set in each harness.

Before, the plugins `simple-harness` and `pi` each had an address and a key of their own, which were nearly always the same two. A **model provider** is a program or a service that has models and is asked for them, with its address and its key. It is set up once, and everything that uses models chooses among those of all providers.

## What it is

- **A plugin of its own, `model-providers`,** which is generic, so that Agents 1 and Home 1 both can have it. Agents 1 has it from the start, and in Home 1 an administrator can add it. Pi and the simple harness go on as two plugins, without settings. What other plugins need is in `@f1/model-providers-sdk`.
- **Each provider is an instance of `model-provider@1`** that an administrator adds, names and removes, such as `model-providers/unsloth`.

| Part | Contains |
| --- | --- |
| Configuration | `address`, such as `http://127.0.0.1:8888/v1`, `key`, which is secret, `isOn`, and `isUsedUnchosen` |
| Outputs | `isReachable`, `models` with the loaded ones first, and `error` with why it cannot be used |
| Calls | `look`, `rename` and `remove` |

- **It has the interface of OpenAI,** as Unsloth, LM Studio, Ollama and most services in the cloud do. Another interface can be added as a type of provider when it is needed.
- **It is set up in Agents, under Configuration,** as the owner chose 2027-01-02, since that is where models are chosen. The section tells at once whether the address and the key work. The plugin offers it as two templates, `ModelProviderList` and `ModelProviderDetails`, so that another page can have it too. The address is such as `#/orchestrator/configuration/model-provider-unsloth`.
- **One that is turned off** is asked for nothing, and a request to it is refused with the reason.
- **It is asked for its models every minute,** and sooner when it does not answer. One that refuses the key is not asked again until its configuration changes or somebody chooses Look again.

## Who has the key

**Only the provider,** as the owner decided 2026-12-31. Whatever wants to use a model does it through the provider, which adds the key and sends the request on.

- **How a request gets from the harness to the provider** was chosen between two ways. In both, the provider is an object in F1, with its settings, its models and whether it can be reached.

| | A. The object gives an address | B. Everything goes through F1 |
| --- | --- | --- |
| What happens | The harness asks the object for a connection. It gets an address on the computer itself with the interface of OpenAI, and a key that is only for this and is worth nothing elsewhere. The plugin adds the real key and sends the request on | The harness calls the object, and the answer comes back on a stream of F1 |
| Pi | Works as it is, since it knows this interface | Needs a small translator beside it, since it knows nothing about F1 |
| Other programs | Can use it, if we want that | Must know F1 |
| Harness on another computer | The address must be opened to the network, with what follows for safety | Works by itself, as everything in F1 |
| Who may use it | The plugin must check it | F1 knows who asks |
| Seen in the Explorer | The provider and its state, and not each request | Each call too |
| Work | Little. The harnesses have this interface today | More: a new shared type for a conversation with tools, which then has to be kept up with what models can do |

**A is chosen,** by the owner 2027-01-02. Configuration and state are in F1, and only the requests to the model go through a local HTTP proxy, with the interface of OpenAI. B can be added to the same object later, such as for flows that ask a model something.

### The proxy

The object `model-providers/proxy`, an instance of `model-providers.proxy@1`, adds model providers, has their order, and gives connections.

- **One connection is for all model providers.** The name of the model says which one a request goes to: `unsloth:unsloth/Qwen4-35B-A3B-GGUF` is the model `unsloth/Qwen4-35B-A3B-GGUF` of `model-providers/unsloth`. An agent can therefore go from one model provider to another in the middle of a session.
- **Its call `connect` returns** `{ address, key }`. Plugins use `followModelAccess` of the SDK, which also gets a new connection when the plugin has started again.
- **It sends on two requests only:** `GET /v1/models` and `POST /v1/chat/completions`. A program with models can have other functions that the real key opens. A redirect is not followed.
- **What a model provider refuses** is written for people, without the key, and has the same status. 401 and 403 become 502, since 401 is what the proxy says about the temporary key.

The limits of A, agreed the same day:

- **The proxy listens only on `127.0.0.1`.** A harness on another computer cannot use it until the port is opened to the network, which is not a part of this.
- **The temporary key is valid until the plugin stops.** The harness then asks for a new connection.
- **The call that gives a connection needs the access level Change.** A guest is refused. The app has a rule for the role Plugin that allows it, so it holds for all installed plugins, since they share that role.
- **A developer can see a model provider and not change it,** since the key could otherwise be sent to another address. The app has a rule for it.

- **The answer is sent on piece by piece** as it comes, so a model is not slower.
- **When the plugin stops, F1 starts it again.** A request that is made or answered meanwhile fails, and the agent says so and stops. It goes on when it is written to, with the same conversation.
- **It is then the one place** that knows what is sent to which provider, so a provider in the cloud can be turned off for all at once. Counting tokens there is put off.

## Choosing a model

- **An agent definition has a list of models in order,** as today, and each says which provider it belongs to: "Qwen4 35B, Unsloth". The next one is used when a provider does not answer, so a list can go from one computer to another.
- **A model provider with "Use without being chosen"** is used when an agent names none: when its list is empty, and for a model without a provider, as all are that were saved before 2027-01-02. They are tried in the order that is set on the page. It is off for a new one, and on for the one that was moved from a harness.
- **Work is otherwise only sent to a model that is on the list,** so nothing is sent to a service in the cloud that nobody has chosen.

## Speech

A provider can have models for speech too, through [the same interface](speech-interface.md). The plugin `speech` shows those that can be used for speaking and hearing among its own. Another F1 is such a provider, but keeps its own setting in Speech at first, since its voices are copied too.

OpenAI's list of models does not say what a model is for. F1 says it about its own, and for others a person chooses it.

## Images

Unsloth has models for images too, as the owner saw 2026-12-31. They come later, and a provider can have them then.

## When F1 got it

Each harness plugin moves its address the first time that it runs with this version, with the call `adopt`:

- **The same address becomes one model provider,** and different addresses become two. An address that was never set counts as the default, `http://127.0.0.1:8888/v1`.
- **The key is not moved.** It is deleted where it was, and the model provider says that it must be set again.
- **It happens once for each plugin,** so a model provider that is removed does not come back.
