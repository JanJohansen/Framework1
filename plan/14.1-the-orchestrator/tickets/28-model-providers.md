# 28: Model providers

**What to build:** the programs with models are set up in one place, with their address and key, and not in each harness. The owner asked for it 2026-12-31. The [design](../../../docs/design/model-providers.md) is agreed.

**Blocked by:** None

- [x] A model provider, such as Unsloth, is an object with an address and a key, and says whether it can be reached and which models it has
- [x] Pi and the simple harness have no address and key of their own
- [x] The models of an agent are chosen among those of all providers
- [x] Only the provider has its key. A harness uses a model through a local HTTP proxy of the plugin, with a temporary key
- [x] The proxy listens only on `127.0.0.1`, and refuses a request without a valid temporary key
- [x] A harness gets a new connection by itself when the plugin has been restarted
- [x] A guest cannot get a connection, and the harness plugins can
- [x] The address that is set in a harness is moved by itself. The key is typed once more, and the page says so
- [x] Each model provider has the setting “Use without being chosen”. Only those with it are used when an agent names none. It is on for the one that is moved, and off for new ones
- [x] The order of the model providers can be changed, and is the order in which they are tried
- [x] The same address in both harnesses becomes one model provider, and different addresses two
- [x] They are set up in Agents, under Configuration, and only an administrator can change them
- [x] One can be turned off, and a request to it is then refused with the reason
- [x] The UI always says "model provider", and not "provider" alone
- [x] The owner has tried it, 2027-01-02

**As built:** one connection is for all model providers, and the name of the model says which one it goes to. An agent that asks a model while the plugin starts again stops and says why, instead of waiting. The plugin has no page of its own, and Agents shows its parts.
