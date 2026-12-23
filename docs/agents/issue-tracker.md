# Issue tracker: GitHub

Specs and tickets for this repo are GitHub issues in the private repo `JanJohansen/Framework1`. Use the `gh` CLI for all operations.

Agreed designs do not go there. They stay in `docs/`, and an issue links to them.

## Conventions

- **A spec** is one issue. Its title starts with `Spec:`.
- **A ticket** is a sub-issue of its spec.
- **Create an issue**: `gh issue create --title "..." --body-file <file>`. Write a body of several lines to a temporary file first, since quoting differs between PowerShell and Bash.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+).
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply or remove labels**: `gh issue edit <number> --add-label "..."` or `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

`gh` finds the repo by itself when it runs inside a clone.

## Labels

`ready-for-agent` means that the issue is described well enough for an AI assistant to work from it. It does not mean that the work may start: the owner still says when.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests.)_

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Blocking

Use GitHub's own issue dependencies, which are visible on the issue page:

```
gh api --method POST repos/JanJohansen/Framework1/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-id>
```

`<blocker-id>` is the numeric database ID of the blocker, from `gh api repos/JanJohansen/Framework1/issues/<number> --jq .id`. It is not the issue number.

A ticket is unblocked when every issue that blocks it is closed. `issue_dependencies_summary.blocked_by` gives the number of open ones.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: an issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: a sub-issue of the map, labelled `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, it is assigned to whoever works on it.
- **Blocking**: as described above.
- **Frontier query**: list the open sub-issues of the map, and drop any with an open blocker or an assignee. The first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the first write of the session.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then add a short summary with a link to the map's Decisions-so-far.

Create the `wayfinder:` labels the first time they are needed.
