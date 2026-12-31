# Audio overview page

A page that visualizes the audio objects of F1 and their links. The owner asked for it 2026-12-31. The page is **agreed and not implemented**. Its content depends on the open questions in [audio routing](talking.md#to-decide).

## Object types and how they connect

Dashed types are [proposed](talking.md#object-types). Thick lines are audio streams, thin lines are text or events.

```mermaid
flowchart LR
  subgraph Sources
    B1["speech.browser@1<br>output microphone"]
    PT["audio.push-to-talk@1<br>output microphone"]:::proposed
    PL["audio.player@1<br>output audio"]:::proposed
  end
  L["speech.listener@1<br>speech to text"]
  F["Flow logic, scripts,<br>orchestrator.member@1"]
  S["speech.speaker@1<br>text to speech"]
  N["speech.snippet@1"]
  subgraph Destinations
    B2["speech.browser@1<br>input speaker"]
    PR["audio.push-to-talk@1<br>input reply"]:::proposed
    SG["audio.speaker-group@1<br>inputs music, announcement, alarm"]:::proposed
  end
  B1 ==> L
  PT ==> L
  L -- heard --> F
  F -- say --> S
  F -- say --> N
  S ==> B2
  S ==> PR
  S ==> SG
  N ==> B2
  N ==> SG
  PL ==> B2
  PL ==> SG
  classDef proposed stroke-dasharray: 5 5
```

`speech.browser@1` and `audio.push-to-talk@1` are drawn twice, since they are both source and destination.

Referenced by the speech types, and not linked in flows:

| Object type | Referenced in | Example of an instance |
| --- | --- | --- |
| `speech.model@1` | `model` | `speech/voxcpm` |
| `speech.voice@1` | `voice` | `speech/voice/anna` |

Outside of the object graph: `TalkButton` and `ReadAloud` at an agent's conversation, which call `speech/studio` directly.

## Not supported today

| What | Status |
| --- | --- |
| Input from any browser, speaker groups, priorities, playing files and URLs | [Proposed](talking.md) |
| Agents as nodes in flows | [Proposed](talking.md#agents-in-flows) |
| Speakers in Home Assistant | Later, number 33 in the [plan](../../plan/README.md#later) |
| Voice activation | Later, number 34 |
| Recording a stream to a file | Not designed |
| Synchronized playback on several devices | Not designed |

## The page

A tab "Overview" on the page Speech, read-only. It shows **instances**, in one column for each stage: sources, speech to text, consumers of the text, text to speech, destinations. The column heading is the name of the type, and each box is an instance.

- **Links across all flows** are shown together, which no single flow does.
- **Live state:** a link is highlighted while its stream is active, and errors are red with the message.
- **Unlinked instances** are visible as such, the usual reason for silence.
- **Models** are below, with their state and the instances that reference them.
- **Clicking an instance** opens its flow, voice or model. The tooltip has the ID and the type name.
- **An empty column** says which type belongs there and how to create an instance.
- It is built on the [drawing area](drawing-area.md) and the existing subscriptions to links and types.

It is not part of the Explorer, which is generic and knows neither models nor voices.

## Decided

The owner, 2026-12-31: a tab on the page Speech, read-only, without video.
