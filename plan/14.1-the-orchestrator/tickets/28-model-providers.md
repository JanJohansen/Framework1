# 28: Model providers

**What to build:** the programs with models are set up in one place, with their address and key, and not in each harness. The owner asked for it 2026-12-31. The main lines of the [design](../../../docs/design/model-providers.md) are agreed.

**Blocked by:** How a harness reaches a provider, which is to be agreed

- [ ] A model provider, such as Unsloth, is an object with an address and a key, and says whether it can be reached and which models it has
- [ ] Pi and the simple harness have no address and key of their own
- [ ] The models of an agent are chosen among those of all providers
- [ ] Only the provider has its key. A harness uses a model through it
