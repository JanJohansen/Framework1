# 06: A harness with a made-up model

**What to build:** the [shared type](../../../docs/design/orchestrator.md#the-shared-type) of harnesses, and the simple harness behind it with a model that gives fixed answers, so that everything after it can be tested without a real one.

**Blocked by:** 05

- [ ] The shared type is in the SDK of the app, with what each harness must do and what it can say that it does not do
- [ ] The plugin of the simple harness makes a harness instance, which is a program of its own, and an agent instance
- [ ] One that crashes does not disturb the others, says so, and can be started again
- [ ] Work can be sent, also while the agent works, and it can be interrupted and stopped
- [ ] The same tests can be run on every harness, and later ones must pass them too
- [ ] No program is left behind when the plugin or F1 ends
