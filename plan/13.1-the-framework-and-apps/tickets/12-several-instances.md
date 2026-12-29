# 12: Several instances

**What to build:** a plugin that allows it can have [several instances](../../../docs/design/framework-and-apps.md#several-instances-of-a-plugin), such as two Home Assistants.

**Blocked by:** [11](11-adding-plugins-in-admin.md)

- [ ] An administrator adds an instance with a name in Admin, and each has its own configuration
- [ ] Each can be disabled, fail and be removed by itself
- [ ] The first instance has the name of the plugin, and no ID in a home changes
- [ ] All instances have the types and the UI of their plugin
- [ ] Adding and removing is a call, which only administrators can use for now
