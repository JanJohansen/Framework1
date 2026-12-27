# How we work

How the owner and an AI assistant take F1 from idea to working code. What to build, and in which order, is in the [plan](../plan/README.md).

"The owner" in this document is the owner of the project, not the owner of a live object as defined in the [glossary](../GLOSSARY.md).

In short: **the owner makes the decisions, and the assistant runs the process.** The owner does not have to know any skills or commands.

## Where things are written

| What | Where | Changes when |
| --- | --- | --- |
| How the whole hangs together | [Architecture](architecture.md) | The design of the whole changes |
| How one part works | `docs/design/`, one document for each part. It describes what F1 **is**, and is corrected when F1 changes | The part changes |
| How a plugin is made | `docs/plugin-guide.md`. It is followed, and corrected when a plugin shows that it is wrong | A plugin shows that something is missing |
| Why something hard to change was decided | `docs/decisions/`, numbered. Not changed later, except to point to what replaced it | Never |
| Facts and measurements | `docs/research/` | Never |
| Terms | [Glossary](../GLOSSARY.md) | A term is agreed |
| Steps, parts, their status, and what is next | [Plan](../plan/README.md) | Something starts, ends or is put off |
| What one part shall do, its tickets and their status | `plan/<number>-<name>/spec.md` | A ticket starts or ends |
| One piece of work | `plan/<number>-<name>/tickets/<NN>-<name>.md` | It is built |
| What is undecided | [Questions](../plan/questions.md) | A question comes up or is answered |

Three rules keep it readable:

1. **A thing is written in one place, and others link to it.** That goes for status above all: the part in the plan, and the ticket in the spec of its part.
2. **What is only said in the chat is lost.** Decisions, and everything that is put off, are written down in the same turn.
3. **The design is kept true.** A ticket is not finished until the design says what F1 now does.

## From idea to code

```
idea  →  design  →  spec and tickets  →  build one ticket at a time  →  the owner tries it
              ↑                                                                  │
              └──────────────────────  feedback becomes tickets  ────────────────┘
```

### Designing

1. The assistant asks questions in rounds, each with a recommended answer (the skill `grilling`). "Yes to all except 3" is a fine answer.
2. If an answer depends on a fact, the assistant finds it (`research`). If it depends on how something looks or behaves, it builds a throwaway `prototype`.
3. Terms and decisions are written down along the way (`domain-modeling`), and the design document says how it will work.
4. The owner confirms that the design is right.

### Building a part

1. The assistant writes the spec and splits it into tickets (`planning`). A small part has a short spec.
2. It builds one ticket at a time, beginning with a failing test (`tdd`).
3. When a part is finished, the assistant has it checked against the spec and our rules (`standards-and-spec-review`).
4. The owner tries it.

### Feedback

What the owner says while trying something becomes a ticket in the part that it is about, **before** anything is changed: one line for each point, in the owner's meaning. Nothing is then lost when there are ten points in one message, and each is ticked when it is done. A point that is put off goes to "Later" in the plan.

**Feedback is given in a new session.** When the assistant has finished something, all of it is in the repo, so the owner can try it and [start a new session](#sessions). Only what is about something still being built belongs in the old one.

### A change to what is seen

Tests do not see that something is ugly, crowded or cut off. After a change to the page, the assistant also takes pictures of it and looks at them, at the normal width and at the width of a phone, with data that resembles a real home. `bun run pictures <steps>` does it, with the made-up home in `tools/made-up-home.ts`.

## What the assistant asks about first

- Moving on to the next step
- Publishing anything where others can see it
- Adding a dependency or choosing a tool
- What F1 may change in the real home, such as a new command to Home Assistant

It does not ask about the rest. It says what it chose, so that the owner can change it.

## Skills

The assistant picks them. They are in `.claude/skills`, and are few on purpose.

| Skill | Used when |
| --- | --- |
| `grilling` | A plan or an idea needs to be questioned. The owner can also start it with `/grilling` and a subject |
| `domain-modeling` | Terms are discussed or a decision is recorded |
| `research` | A decision depends on facts |
| `prototype` | A question is easier to answer by trying than by talking |
| `planning` | A design becomes a spec and tickets, or feedback becomes tickets |
| `codebase-design` | The interface of a package or plugin is designed |
| `tdd` | Something is built or fixed |
| `diagnosing-bugs` | Something is broken or slow |
| `standards-and-spec-review` | A part is finished |

## Branches and commits

- **Everything is developed on `main`,** so that the owner sees changes right away. There is only one developer, so nobody else is disturbed.
- **The assistant commits and uploads** whenever a piece of work is finished, without asking. The tests and the type check pass first, so `main` always works.
- **Prototypes are kept on branches named `prototype/...`**, which are never merged. The documents link to what was learned from them.
- **Versions are marked with tags** on `main`, such as `v0.1.0`, once there is something to release.

## Sessions

Everything said in a session is sent along with each new message. A long session therefore becomes slower and costs more, and the assistant overlooks more. A new session starts empty and reads only what it needs, so it must be able to continue from the repo alone.

The assistant says when it is a good time for a new one: when a ticket or a part is finished, or when the next topic does not need the details of this one. It first writes down what was decided and what is open, and commits.

**A new session always starts with the same line: "Continue with F1".** The assistant then reads the plan and the open questions, and answers with:

1. Where the project is, and what comes next.
2. What was built last and is to be tried, so that the owner can give feedback.
3. The open questions for what comes next, each with enough explanation to be answered without the earlier session, and with a suggested answer.

The owner answers in one message, such as "1 yes, 2 no because …", with feedback in the same message. The questions therefore have plain numbers from 1 in what the assistant writes, and no codes. Questions are therefore always written in [questions](../plan/questions.md) before a session ends, and never only in the chat.

**The model matters.** Designs, decisions and reviews need the most capable one. A ticket that is well described can be built by a smaller one, and is then reviewed by the larger.
