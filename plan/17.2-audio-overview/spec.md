# Spec: Audio overview

A read-only page that draws all audio objects in F1 with their links and where they run, so that one sees how the audio system is connected and why something is silent. The owner agreed to it 2026-12-31.

[Design](../../docs/design/sound-overview.md)

## What it does

- All instances and links are in one drawing, across flows, with runtime boundaries: browsers, the F1 server with its plugins, and the model process.
- One sees what is active, what fails, and what is not linked to anything.

## Decisions

By the owner, 2026-12-31: it is read-only and has no video. Instances and types are never mixed up.

Whether the tab is on the page Speech, as first agreed, or on a page Audio, is a [question](../questions.md#to-decide), since the plugin `audio` came later.

## Out of scope

Creating links in the drawing, and video.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The drawing](tickets/01-the-drawing.md) | Not started |
| [02 Live state and models](tickets/02-live-state-and-models.md) | Not started |
