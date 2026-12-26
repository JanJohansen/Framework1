# 0016: A recording policy follows from the type of value

**Status:** accepted by the project owner, 2026-12-26.

## Context

Until now, a plugin suggested a policy by its name for each output, and an administrator could choose another. Two questions were mixed: whether something is recorded, and how long it is kept. A policy for texts could be chosen for a number, and nobody could see from the outside why an output had the policy that it had. How entries can be compacted has always followed from the type of value.

## Decision

- **Whether an output is recorded is yes or no.** `recording` is `true` or `false`, both where a plugin suggests it and where an administrator chooses. Who may choose is still as in [ADR 0011](0011-administrators-decide-what-is-recorded.md).
- **Which policy applies follows from the type of value.** There is one for numbers, one for booleans and choices, and one for texts and everything else.
- **An event follows the policy of the data that it carries.** One without data follows that of booleans.

## Consequences

- One output cannot be kept longer than others with the same type of value. Policies that an administrator adds can come later. Each will be made for a type of value, and the name of one can then stand where `true` stands now.
- An event with a text is deleted after 30 days, while one with a choice is kept for a year, and then as a count for each day.
- A plugin that sends the name of a policy is refused.
