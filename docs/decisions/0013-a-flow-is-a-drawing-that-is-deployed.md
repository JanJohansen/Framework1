# 0013: A flow is a drawing, and its objects are made from it when it is deployed

**Status:** accepted, 2026-12-25. Changes what the protocol design said, that links are the only place where the links of a flow are stored.

## Context

The owner has decided that a change to a flow takes effect only when it is deployed. A flow is then in two versions at the same time: the one that runs, and the one that is being edited. The nodes and links of the second must not exist as live objects, since a link that exists carries data.

## Decision

The object of a flow holds two drawings, `deployed` and `draft`. The nodes that the flow makes, and its links, are objects that the flow engine makes from the deployed drawing. If they differ, the drawing is right.

## Considered options

- **The objects are the flow,** and the draft is a list of changes to them. Nothing is stored twice, but to draw the draft, everybody would have to apply the changes, and a change could fit no longer.
- **A draft of each object,** marked so that the hub leaves it alone. Every program that looks at links would have to know about drafts.

## Consequences

- Undo, copying and going back to what runs are simple, since a drawing is plain data.
- A flow can be saved in a file or moved to another F1 later.
- The settings of a node are in the drawing and not in the configuration of its object, which takes effect at once.
