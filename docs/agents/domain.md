# Domain docs

How the engineering skills should use this repo's documentation when they explore the codebase. The repo has a single context: one glossary and one folder of ADRs for everything.

## Before exploring, read these

- **`GLOSSARY.md`** in the root: the terms.
- **`docs/adr/`**: the decisions that touch the area you are about to work in.
- **`docs/architecture.md`**: the overall design and the open questions. It links to the design document of each part, such as `docs/core-db.md`, `docs/protocol.md` and `docs/framework-sdk.md`.

`docs/plan.md` holds the steps and how far the project is. `docs/research/` holds the facts and measurements behind the decisions. Read it when you need to know why.

## Use the glossary's vocabulary

When your output names a domain concept, such as in an issue title, a refactoring proposal or a test name, use the term as defined in `GLOSSARY.md`. Do not drift to words the glossary lists under _Avoid_.

If the concept you need is not in the glossary, either the project uses another word for it, or there is a real gap. Note a gap for `domain-modeling`.

## Say so when you contradict an ADR

If your output contradicts an existing ADR, say it openly instead of silently overriding it:

> _Contradicts ADR 0006 (scopes end subscriptions), but worth reopening because…_
