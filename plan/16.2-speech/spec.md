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
| [02 The plugin and the models on the processor](tickets/02-the-models-on-the-processor.md) | Done |
| [03 The models on the graphics card](tickets/03-the-models-on-the-graphics-card.md) | Done |
| [04 Voices](tickets/04-voices.md) | Done |
| [05 Snippets](tickets/05-snippets.md) | Done |
| [06 Speech in flows](tickets/06-speech-in-flows.md) | Done |
| [07 A browser as microphone and speaker](tickets/07-a-browser-as-microphone-and-speaker.md) | Done |
| [08 One speech server for several apps](tickets/08-one-speech-server-for-several-apps.md) | Done |
| [09 Talking to an agent](tickets/09-talking-to-an-agent.md) | Done |
| [10 The volume of a voice](tickets/10-the-volume-of-a-voice.md) | Done |
| [11 What the owner found](tickets/11-what-the-owner-found.md) | Done |
| [12 The interface of OpenAI](tickets/12-the-interface-of-openai.md) | Done. The models of other programs are [put off](../README.md#later) |
| [13 More models to choose between](tickets/13-more-models-to-choose-between.md) | Done |
| [14 Speech begins sooner](tickets/14-speech-begins-sooner.md) | Done |
| [15 Edda and Plapre](tickets/15-edda-and-plapre.md) | Done. Plapre is [put off](../README.md#later) |
| [16 Speech blocks in the flow editor](tickets/16-speech-blocks-in-the-flow-editor.md) | Done |
| [17 The sound of a browser, without asking](tickets/17-the-sound-of-a-browser-by-itself.md) | Done |
| [18 The voice is chosen from a list](tickets/18-the-voice-is-chosen-from-a-list.md) | Done |
| [19 The state of the model at text to speech](tickets/19-the-state-of-the-model.md) | Done |
| [20 What the owner found when an agent read aloud](tickets/20-what-the-owner-found-with-agents.md) | Done |
| [21 No error that is none in the log](tickets/21-no-error-that-is-none-in-the-log.md) | Done |
| [22 The memory of VoxCPM2](tickets/22-the-memory-of-voxcpm2.md) | To be tried |
