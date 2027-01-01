# Spec: Audio

A generic plugin `audio` that owns audio devices, routing, speaker groups and playback, so that flows can play music, announcements and alarms in any browser, and be spoken to from any browser. The owner agreed to the design 2026-12-31.

[Design](../../docs/design/talking.md), with where each object runs in the [audio overview](../../docs/design/sound-overview.md)

## What it does

- A flow links audio to one browser, to all browsers, or to a configured group.
- An announcement lowers the volume of `audio`, and an alarm mutes both.
- A push-to-talk button on a dashboard works in every browser, and the reply is played in the browser that asked.
- A flow plays audio files, and later internet radio.
- Text to speech is configured in F1 and not in each browser.

## Decisions

By the owner, 2026-12-31:

- The types and their names are those of the [design](../../docs/design/talking.md#object-types).
- The priorities are `audio`, `announcement` and `alarm`, and the browser mixes.
- Announcements wait for each other, and so do alarms. The latest `audio` replaces the one before it.
- MP3 and internet radio are decoded by ffmpeg.

By the owner, 2027-01-01, after having tried it:

- An announcement lowers `audio` to 10 %, and it can be changed for all of F1.
- A buffer of 60 seconds, a fade of 0.2 seconds, and the times between new attempts are right.
- A repeated siren may block other alarms in the same browser until it is stopped.
- A player plays either a file or a URL, and large files are not in the backups. How is in [ticket 11](tickets/11-what-a-player-plays.md).

Chosen by the assistant:

- A waiting stream is buffered for up to 60 seconds. See [streams with the same priority](../../docs/design/talking.md#streams-with-the-same-priority).
- Existing links to the input `speaker` of a browser become links to `announcement`, since only speech could be linked to it.

## What was found in the code

- **A stream link is open all the time,** also when nothing is played, and the hub opens it again a second after it has ended. An open stream therefore does not mean that something is played. What is played goes from the first piece to the piece with the mark *end*.
- **A stream input accepted one sender, and one link.** Without ticket 01, a group that is linked to a browser would block every other sender for good.
- **F1 has no general mechanism for migrations.** A plugin reads what it has saved when it starts, and announces it again. The IDs of the instances and `<client>/sound` stay as they are, so only type names and one port name change.
- **Recording and playback are inside the UI of `speech`,** and plugins cannot import each other. What both need goes in `@f1/audio-sdk`.
- **Both apps list their approved plugins,** and need `audio` there. `speech` does not work fully without it, and must say so when it is disabled.

## Out of scope

Groups by tag, speakers in Home Assistant, voice activation, recording to a file, and synchronized playback on several devices.

**Known limit:** the router sends a reply to the browser that talked last. If somebody else talks before the reply has begun, it is played there instead.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A stream input with several senders](tickets/01-a-stream-input-with-several-senders.md) | Done |
| [02 The browser is an audio device](tickets/02-the-browser-is-an-audio-device.md) | Done |
| [03 The names of the speech types](tickets/03-the-names-of-the-speech-types.md) | Done |
| [04 Priorities](tickets/04-priorities.md) | Done |
| [05 Speaker groups](tickets/05-speaker-groups.md) | Done |
| [06 The push-to-talk router](tickets/06-the-push-to-talk-router.md) | Done |
| [07 The player](tickets/07-the-player.md) | Done |
| [08 MP3 and internet radio](tickets/08-mp3-and-internet-radio.md) | Done |
| [09 Text to speech independent of browsers](tickets/09-text-to-speech-independent-of-browsers.md) | Done |
| [10 What the owner found](tickets/10-what-the-owner-found.md) | Done |
| [11 What a player plays](tickets/11-what-a-player-plays.md) | Done |
| [12 The volume during announcements is a port](tickets/12-the-volume-is-a-port.md) | Done |
| [13 The folder picker](tickets/13-the-folder-picker.md) | To be tried |
| [14 A player plays a folder](tickets/14-a-player-plays-a-folder.md) | To be tried |
