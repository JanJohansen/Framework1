# How we work

This document describes how the owner and an AI assistant take Framework1 from idea to working code, and which skill is used when. What to build, and in which order, is in the [plan](architecture.md#plan).

"The owner" in this document is the owner of the project, not the owner of a live object as defined in the [glossary](../GLOSSARY.md).

In short: the owner makes the decisions, and the assistant runs the process.

## How much the assistant does

The assistant leads, and the owner approves. The owner does not need to know the skills or type any commands.

The assistant:

- starts each session by saying which step the project is at, what is undecided, and what it suggests doing next
- picks the right skill, and says in one sentence what it is for
- asks questions in rounds, each with a recommended answer
- records decisions as they are made: terms in `GLOSSARY.md`, important decisions in `docs/adr/`, and everything else in the design documents
- looks up facts itself instead of asking
- says when a step is finished, and updates the current step in the plan
- commits each finished piece of work, uploads it to the private GitHub repo, and creates the branches for it

It asks first before:

- moving on to the next step
- starting one of the skills in the next section
- merging into `main`
- publishing anything where others can see it
- adding a dependency or choosing a tool

Later, once a few tickets have gone well, the assistant could build one ticket after another without asking in between. That is decided when the project gets there. Design always needs the owner, because it consists of decisions.

## Skills that need a yes

The assistant suggests these at the right time and starts them after a yes. The owner can also start one at any time by typing its command. Text after the command tells the skill what to work on, for example `/grill-with-docs the Core DB`.

| Command | When | What happens | Result |
| --- | --- | --- | --- |
| `/grill-with-docs` | At the start of every design step | Rounds of questions until nothing is left undecided | Glossary terms and ADRs |
| `/setup-matt-pocock-skills` | Once, before the first `/to-spec` | Asks where specs and tickets are kept: GitHub, GitLab or files in this repo | Settings in `docs/agents/` |
| `/to-spec` | When a design is agreed | Asks where to test, then writes down what has been discussed | A spec |
| `/to-tickets` | When there is a spec | Proposes small pieces of work and asks if the split is right | Tickets, in order of dependency |
| `/handoff` | When a session has become long, or before a break | Summarises the conversation | A file for the next session, in the system's temporary folder |
| `/wayfinder` | When a step needs several sessions of decisions | Maps the decisions as tickets, then takes one per session | A map of decisions |
| `/improve-codebase-architecture` | Now and then, once there is code | Looks for parts that are harder to use or test than they should be | A report with suggestions to choose from |

`/grill-with-docs` is `grilling` and `domain-modeling` together.

## Skills the assistant starts itself

No yes and no command is needed. Asking in plain words is enough, for example "try out how this should look".

| Skill | The assistant uses it when |
| --- | --- |
| `grilling` | A plan or an idea needs to be questioned |
| `domain-modeling` | Terms are discussed or a decision is recorded |
| `research` | A decision depends on facts from documentation or other sources |
| `prototype` | A question is easier to answer by trying than by talking |
| `codebase-design` | The interface of a package or plugin is designed |
| `tdd` | Something is built or fixed, starting with a failing test |
| `standards-and-spec-review` | A piece of work is finished and should be checked against the spec and the project's rules |
| `diagnosing-bugs` | Something is broken or slow |

## A design step

Steps 1 to 3 of the plan, and the start of every later step.

1. The assistant asks questions in rounds, and the owner answers. "Yes to all except 3" is a fine answer.
2. If an answer depends on a fact, the assistant uses `research`. If it depends on how something behaves or looks, it builds a `prototype`.
3. Terms and decisions are recorded along the way.
4. The owner confirms that the design is right. Only then is the step finished.

## A building step

Step 4 of the plan, and the second half of every later step.

1. After a yes, `/to-spec` turns the design into a spec, and `/to-tickets` splits it into tickets.
2. The assistant builds one ticket at a time with `tdd`. The owner agrees which interfaces to test before the first test is written.
3. `standards-and-spec-review` checks the result.
4. The owner tries it and approves it.

## Branches and commits

The assistant commits and uploads whenever a piece of work is finished, without asking, and never commits directly on `main`.

- **`main` always works.** The documents in it are agreed, and the tests pass.
- **Each piece of work has a short-lived branch**, named after what it is: `design/core-db`, `feature/home-assistant` or `fix/lost-subscription`.
- **A branch is merged when its work is done:** a design when the owner has agreed to it, and code when its tests pass, it has been reviewed and the owner has tried it. The assistant suggests the merge and does it after a yes. The branch is then deleted.
- **Prototypes are kept on branches named `prototype/...`**, which are never merged. The documents link to what was learned from them.
- **There is no `develop` branch.** It is useful when finished work has to wait for a release. Until there are releases, it would only add a second merge.
- **Versions are marked with tags** on `main`, such as `v0.1.0`, once there is something to release.

## Between sessions

### When to start a new session

Everything said in a session is sent along with each new message. A long session therefore becomes slower and costs more, and the assistant becomes more likely to overlook something. A new session starts empty and reads only what it needs.

The assistant says when it is a good time. That is:

- after a branch has been merged, or a step of the plan is finished
- when the next topic does not need the details of the current one
- when a session has become long, at the next point where nothing is half finished

It is a bad time in the middle of a round of questions, or while something is running in the background.

Before suggesting it, the assistant:

1. records everything that was decided, and what is still open
2. updates the current step in the plan with what comes next
3. commits
4. gives the owner one line to start the new session with, such as "Continue with the Core DB design"

If something is still being discussed, the assistant suggests `/handoff` first.

### What makes this work

An assistant does not remember earlier conversations reliably, so anything that matters must be in the repo. A new session should be able to continue from the plan, the open questions, the glossary and the ADRs alone. If it asks about something that was already decided, that decision was not recorded well enough, and the document should be corrected.
