# Fencing agents in

How an agent can be kept in its folder without Docker, for the [orchestrator](../design/orchestrator.md#safety). Read and tried 2026-12-29.

## Two different things

| | A guard in the harness | A fence of the operating system |
| --- | --- | --- |
| How | The harness looks at each tool call before it runs | The command runs with fewer rights |
| Stops | The harness's own tools for files, exactly | Whatever the command does, also in programs that it starts |
| Does not stop | A command. `bun run test` runs code that the agent has just written, and no text of a command shows what it will do | What is allowed, such as deleting everything in the folder |
| In Pi | An event before each tool, which can block it. Pi has an example, `protected-paths.ts` | An example, `sandbox`, with the library below |

**A guard is enough when a person is asked about each command.** That is how Claude Code works on Windows, where [it has no sandbox](https://code.claude.com/docs/en/sandboxing), also in VS Code. What protects is then the answer of the person, or the list of what is allowed without asking.

**A fence is worth its trouble when commands run without being asked about,** such as at night. An earlier version of this page said that both are always needed, which was wrong.

**The owner has decided, 2026-12-29:** the guard comes with the first harness and works on Windows itself. A fence is prepared for and left out.

## What can make the fence

| | What it is | On Windows | For us |
| --- | --- | --- | --- |
| [`@anthropic-ai/sandbox-runtime`](https://github.com/anthropics/sandbox-runtime) | A library and a command that Claude Code uses. It limits which folders can be read and written, and which network addresses are reached. On Linux it uses bubblewrap | **Alpha.** Needs an administrator once, and makes a user account and rules in the firewall | The best candidate, if a fence is made. It calls itself a research preview, so its interface can change |
| [bubblewrap](https://github.com/containers/bubblewrap) alone | The Linux program below that library | No, only in WSL | Works, but we would make the network rules ourselves |
| [The sandbox of Codex](https://openai.com/index/building-codex-windows-sandbox/) | Part of OpenAI's own harness | Yes, with accounts of its own | Belongs to that harness |
| Gondolin | A small virtual machine for each agent. Pi has an example | Needs QEMU. Not looked into | More than is needed now |
| A user account for agents | What Windows and Linux have always had | Yes | Protects files, but does not limit the network, and we would set it up ourselves |
| Docker | A container | Yes | Not at first, as the owner decided |

**In a Docker container,** as F1 is on the home server, the library has only a weaker mode. That matters when the orchestrator moves there.

## Trial in WSL

In the Ubuntu of the owner's computer, where bubblewrap 0.11.1 was installed already. It was tried alone, without the library:

| What the command tried | Came of it |
| --- | --- |
| Write in its folder | Worked |
| Read a folder that was hidden | Not there |
| Write in the home folder, or on the disk of Windows | Refused |
| Reach the network | Refused |
| **Start a Windows program** | **Worked, so it got out.** WSL lets Linux programs start Windows ones, which run outside of the fence |
| The same, when the folder `/run` was hidden | Failed |

Ten commands took 0.1 seconds together, so the fence costs nothing that is noticed.

The documentation of Claude Code says that its sandbox, which uses the library, does not let Windows programs start in WSL. That has not been tried.

## Unsloth

[Unsloth](https://unsloth.ai/docs/basics/api) has the interface of OpenAI with tools, and needs a key. It also has tools of its own that run commands and search the web where Unsloth runs. **They must be off,** since our guard does not see them. `unsloth run` has them on unless it is started with `--disable-tools`. The desktop app and `unsloth studio` have them off unless a request says `enable_tools`. `GET /v1/models` lists the models.
