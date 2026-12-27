---
name: planning
description: Turn an agreed design, or the user's feedback on something they tried, into a spec and tickets in `plan/`. Use when a design is settled and building is next, when the user gives feedback with one or more points, or when something is put off until later.
---

# Planning

Everything is in `plan/`. A **step** has **parts**, a part has a folder `<number>-<name>/` with a `spec.md` and `tickets/<NN>-<name>.md`. `plan/README.md` has the steps, the parts and what is next.

**A status is written in one place.** That of a part is in `plan/README.md`, and that of a ticket in the table at the end of its spec. Never write one anywhere else, also not in the ticket.

## From a design to a spec

Write from what has been agreed. Do not interview the user again; if something is really undecided, use `grilling` first.

```markdown
# Spec: <part>

What it is for, in two or three sentences, from the user's side. When it was approved. Links to the design.

## What it does
What somebody can do or see that they could not before.

## Decisions
What was decided, and by whom when it matters.

## Out of scope
What a reader could expect, but is not included.

## Tickets
| Ticket | Status |
| --- | --- |
| [01 Name](tickets/01-name.md) | Not started |
```

Its length follows the part. What F1 *is* goes in the design document, and the spec links to it.

## From a spec to tickets

- **A ticket is a thin slice through everything it needs**, from the plugin to the page, and can be tried on its own. It is not one layer.
- **It fits in one session.** What makes the change easy comes first.
- **A wide, mechanical change**, such as a new name used in a hundred places, is not a slice. Add the new beside the old, move the users over in batches, and then remove the old.

```markdown
# <NN>: <Name>

**What to build:** what works afterwards, from the user's side.

**Blocked by:** 01, or None

- [ ] Something that can be checked, one line each
```

Add `**As built:**` when something turned out differently than planned. Avoid file names and code in what is planned, since they change.

## From feedback to a ticket

Do this **before** changing anything.

1. Write each point as one line of a checklist, in the user's meaning. Ten points in a message are ten lines.
2. Put them in the part that they are about. A new ticket is fine in a part that was finished, whose status then changes.
3. A point that is put off goes to "Later" in `plan/README.md`, and an unanswered question to `plan/questions.md`.
4. When it is built, go through the list again, and look at the result for each line before it is ticked.

## When a ticket is finished

Tick its lines, change its status in the spec, and correct the design document if F1 now does something else than it says.
