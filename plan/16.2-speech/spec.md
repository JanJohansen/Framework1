# Spec: Speech

F1 hears what is said and speaks with voices that the user has made, in both Home 1 and Agents 1. The owner approved it 2026-12-31.

[Design](../../docs/design/speech.md) · [Research](../../docs/research/speech-models.md)

## What it does

- A page installs the models, makes voices from recordings, and saves snippets of text.
- Flows turn speech into text and text into speech, with a browser as the microphone and the speaker.
- Home 1 uses the models on another computer.
- A button is held to talk to an agent, and the answer is heard.

## Decisions

They are in the [design](../../docs/design/speech.md#decided-by-the-owner).

## Out of scope

Listening without a button, speakers and cameras in Home Assistant, training of models, and telling who speaks.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A trial of the models](tickets/01-a-trial-of-the-models.md) | Done |
| [02 The plugin and the models on the processor](tickets/02-the-models-on-the-processor.md) | Not started |
| [03 The models on the graphics card](tickets/03-the-models-on-the-graphics-card.md) | Not started |
| [04 Voices](tickets/04-voices.md) | Not started |
| [05 Snippets](tickets/05-snippets.md) | Not started |
| [06 Speech in flows](tickets/06-speech-in-flows.md) | Not started |
| [07 A browser as microphone and speaker](tickets/07-a-browser-as-microphone-and-speaker.md) | Not started |
| [08 One speech server for several apps](tickets/08-one-speech-server-for-several-apps.md) | Not started |
| [09 Talking to an agent](tickets/09-talking-to-an-agent.md) | Not started |
