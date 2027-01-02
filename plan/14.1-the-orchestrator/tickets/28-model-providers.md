# 28: Model providers

**What to build:** the programs with models are set up in one place, with their address and key, and not in each harness. The owner asked for it 2026-12-31. The [design](../../../docs/design/model-providers.md) is agreed.

**Blocked by:** None

- [ ] A model provider, such as Unsloth, is an object with an address and a key, and says whether it can be reached and which models it has
- [ ] Pi and the simple harness have no address and key of their own
- [ ] The models of an agent are chosen among those of all providers
- [ ] Only the provider has its key. A harness uses a model through a local HTTP proxy of the plugin, with a temporary key
- [ ] The proxy listens only on `127.0.0.1`, and refuses a request without a valid temporary key
- [ ] A harness gets a new connection by itself when the plugin has been restarted
- [ ] A guest cannot get a connection, and the harness plugins can
- [ ] The address that is set in a harness is moved by itself. The key is typed once more, and the page says so
- [ ] The UI always says "model provider", and not "provider" alone
