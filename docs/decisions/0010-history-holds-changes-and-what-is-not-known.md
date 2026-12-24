# 0010: History holds changes, and says what is not known

**Status:** accepted, 2026-12-24. The assistant decided it on behalf of the project owner, who had asked it to go on alone, and the owner has not looked at it yet.

## Context

F1 records states and events for years. Most states in a home change seldom, F1 is not always running, and old entries are compacted. What is saved is hard to change afterwards, since what was not saved cannot be made up.

## Decision

- **An entry of a state is a change, and holds until the next one.** A value that is sent again is not saved again.
- **When F1 cannot know a value, that is saved as well.** The history has an entry without a value from the moment when the object went offline, recording stopped or F1 stopped. A graph can then show a hole instead of a straight line.
- **What the owner says about the time counts.** Owners give each value the time when it was measured. If a value is the same after a gap, and its time is from before it, nothing changed meanwhile, and the gap is removed. After a restart of F1, a lamp that has been on all the time has no hole.
- **A compacted entry says how much of its period is known,** and averages are weighted by time. Compacted entries can therefore be compacted again, from hours into days, without becoming wrong.
- **History belongs to the ID of an object and the name of a port.** It stays when the object is gone, and is not moved when an ID changes.

## Consequences

- Nobody can see how often an unchanged value was measured. A sensor that is stuck looks like one that measures the same.
- After a power failure, up to the last minute can look unknown.
- An owner that gives no times, and is restarted together with F1, has a gap each time, even if nothing changed.
- Names of ports must be stable. That is why the [main entity](0009-shared-types-for-the-main-entity.md) had to be settled first.
