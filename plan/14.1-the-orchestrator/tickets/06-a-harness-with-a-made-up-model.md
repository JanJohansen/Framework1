# 06: A harness with a made-up model

**What to build:** the [shared type](../../../docs/design/orchestrator.md#the-shared-type) of harnesses, and the simple harness behind it with a model that gives fixed answers, so that everything after it can be tested without a real one.

**Blocked by:** 05

- [x] The shared type is in the SDK of the app, with what each harness must do and what it can say that it does not do
- [x] The plugin of the simple harness makes a harness instance, which is a program of its own, and an agent instance
- [x] One that crashes does not disturb the others, says so, and can be started again
- [x] Work can be sent, also while the agent works, and it can be interrupted and stopped
- [x] The same tests can be run on every harness, and later ones must pass them too
- [x] No program is left behind when the plugin or F1 ends

**As built:** the made-up model is a small program with the interface of OpenAI, which a test decides the answers of. The simple harness therefore speaks with it as with a real one, and Pi can use it too.

- **Only the orchestrator controls agents.** Any approved client could otherwise change the permission mode of an agent, and so let commands run on the computer. The SDK now tells the owner of an object which client makes a call.
- **A program ends when its input does,** so that none is left also when the plugin has crashed.
