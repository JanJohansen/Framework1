# Spec: Streams

Sound, and later video, goes from one object to another through F1, also across a link in a flow. The owner asked for it 2026-12-31, for [speech](../16.2-speech/spec.md), and wants it prepared for video, such as that of the Reolink cameras in Home Assistant.

[Design](../../docs/design/protocol.md#streams)

## What it does

- An object has stream outputs and stream inputs, and a program opens them with the SDK.
- A link carries a stream from an output to an input, and the flow editor draws it.
- The source runs only while somebody receives.

## Decisions

- **The design from step 3 is built,** with one addition, a mark for the end of a part, such as when somebody lets go of the button. The assistant chose it.
- **The hub does not know what is in a stream,** so video needs nothing more from it.

## Out of scope

Video from Home Assistant and a picture on a dashboard, recording of streams, direct connections between clients, and streams from small devices.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Streams through the hub](tickets/01-streams-through-the-hub.md) | Done |
| [02 Links that carry streams](tickets/02-links-that-carry-streams.md) | Done |
| [03 Streams on the page](tickets/03-streams-on-the-page.md) | Done |
