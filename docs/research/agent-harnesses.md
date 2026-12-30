# Agent harnesses

How another program can start, follow and control the programs that run AI agents, for the [orchestrator](../design/orchestrator.md). Read 2026-12-29. Pi is from the documentation of version 0.80.2, which is installed on the computer of the owner, and the others from the web. Pi has been tried since then, 2026-12-30, and [what we saw](#what-we-saw-in-pi) is below.

## How each is controlled

| | Pi | Claude Code | GitHub Copilot |
| --- | --- | --- | --- |
| Way in | `pi --mode rpc`: JSON lines on stdin and stdout. Also a library, `@earendil-works/pi-coding-agent` | The library `@anthropic-ai/claude-agent-sdk`, which runs Claude Code as a program | The library `@github/copilot-sdk`, which runs the Copilot CLI |
| Send a message while it works | Yes: `steer` arrives after the tools that run now, `follow_up` when it is done | Yes, with streaming input | Not read |
| Interrupt | `abort` | `interrupt()`, with streaming input | Not read |
| Go on after a restart | Each session is saved in a file | `resume` with the ID of the session | `resumeSession(id)` |
| What happens | Events for turns, texts as they are written, and tools with their progress | Messages of about the same types, also from its subagents | More than 40 types of events |
| Tokens and cost | `get_session_stats`, with how full the context is | In the messages and the result | Not read |
| Asks before it uses a tool | **No, by design.** An extension can stop each tool and ask, and the question comes out through the same protocol | `canUseTool` | `onPermissionRequest`, and nothing is allowed without it |
| Tools from the program | An extension | MCP servers, also inside the program | `defineTool` |
| Local models | Ollama, LM Studio, vLLM and others, in `models.json` | Not looked into | Yes, with a provider of one's own such as Ollama |

Sources: [Pi RPC](https://unpkg.com/@earendil-works/pi-coding-agent@0.83.0/docs/rpc.md), [Pi models](https://pi.dev/docs/latest/models), [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript), [its permissions](https://code.claude.com/docs/en/agent-sdk/permissions), [Copilot SDK](https://docs.github.com/en/copilot/get-started/sdk-quickstart), [its limits](https://docs.github.com/en/copilot/how-tos/copilot-sdk/troubleshooting/compatibility) and [own providers](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/byok).

- **Pi has no sandbox and no questions.** It does what the user account that started it can do. Its documentation advises a container for work that nobody watches.
- **Pi leads no other agents by itself.** An example extension starts more Pi programs for that.

## Agent Client Protocol

[ACP](https://agentclientprotocol.com/protocol/overview.md) is a common protocol between editors and agents: starting and cancelling, questions about permission, tools and plans. [Copilot, OpenCode and Gemini CLI](https://agentclientprotocol.com/get-started/agents.md) know it themselves. Pi and Claude need an adapter, and that for Pi is made by a third party. We found nothing in its overview about sending a message to an agent that is working.

## Not known yet

| Question | Why |
| --- | --- |
| May Claude Code be used through the SDK with a personal subscription? | The [documentation](https://code.claude.com/docs/en/agent-sdk/overview) says that others may not offer a login with claude.ai in their products, and to use an API key. It does not say what holds for one's own use |
| Is the Copilot SDK finished, or a preview? | A search result says preview, and the pages that we read do not say |
| Does a local model lead other agents well enough? | It must be tried |

## What we saw in Pi

Tried 2026-12-30 with version 0.80.2, in RPC mode, for the [harness](../design/orchestrator.md#pi) that uses it.

- **It runs with Bun** as well as with Node, and is ready in less than a second.
- **An extension can register tools and a program with models** when it is loaded. It cannot ask the program that started Pi anything before `session_start` is over, since Pi reads its input only after that.
- **A dialog of an extension is a way to ask** the program that started Pi, and to wait for the answer as long as it takes.
- **A user message that comes while Pi works** is read before the next request. One that comes just when a run ends, or when it is interrupted, stays until Pi is told something more. `get_state` says how many wait.
- **`agent_end` comes a moment before Pi can begin again,** and Pi can go on by itself after it, to sum up the conversation.
- **It refuses arguments that do not fit the schema** without asking the extension, and tells it only as the end of a tool.
- **It always sends a key** to a program with models, and Unsloth refuses a wrong key although it needs none.
- **It ends at once** when an extension that was asked for cannot be loaded.
