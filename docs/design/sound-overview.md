# Overview of the sound design

How all that has to do with sound in F1 fits together, and a page that shows it as it is right now. The owner asked for the big picture, 2026-12-31. The page is **agreed in part, and not built**.

**Types and objects are kept apart,** as the owner wants. The first drawing has only object types, and says what can be linked to what. The page shows the objects that exist.

## The object types

What is dashed is [proposed](talking.md) and not built.

```mermaid
flowchart LR
  subgraph From people
    B1["Browser with sound<br>speech.browser@1<br>output microphone"]
    SM["Shared microphone<br>speech.shared-microphone@1<br>output microphone"]:::proposed
  end
  L["Speech to text<br>speech.listener@1"]
  F["Anything with a text<br>a flow, a script,<br>or an agent, orchestrator.member@1"]
  subgraph Makes sound
    S["Text to speech<br>speech.speaker@1"]
    N["Snippet<br>speech.snippet@1"]
  end
  subgraph To people
    B2["Browser with sound<br>speech.browser@1<br>input speaker"]
    SA["Shared microphone<br>speech.shared-microphone@1<br>input answer"]:::proposed
    SS["Shared speaker<br>speech.shared-speaker@1<br>input speaker"]:::proposed
  end
  B1 == sound ==> L
  SM == sound ==> L
  L -- text --> F
  F -- text --> S
  F -- say it --> N
  S == sound ==> B2
  S == sound ==> SA
  S == sound ==> SS
  N == sound ==> B2
  classDef proposed stroke-dasharray: 5 5
```

- **A browser is there twice,** since the same object is both a microphone and a speaker. So is a shared microphone, which passes the answer back.
- **There are two types of lines.** Sound, the thick ones, goes on streams, and what was said goes as text. Only text can be used by the other blocks of a flow.
- **Sound can go directly** from any microphone to any speaker, without a model. A broadcast of one's own voice does.

These are used by the types above, and are not linked in flows:

| Object type | Used by | What it is |
| --- | --- | --- |
| `speech.model@1` | Speech to text, text to speech and snippets, in `model` | A model that hears or speaks, such as the object `speech/voxcpm`. Many objects can use the same one, and it can run on another computer |
| `speech.voice@1` | Text to speech and snippets, in `voice` | A voice made from a recording, such as the object `speech/voice/anna` |

**Beside the objects** are the button for talking at an agent's conversation and Read aloud. They use the models through `speech/studio`, and no flow sees them. [Talking from a dashboard](talking.md#what-is-not-an-object-today) says which of it should become objects.

## What is missing

| What | Where it stands |
| --- | --- |
| A microphone from anywhere, and a speaker to anywhere | [Talking from a dashboard](talking.md), proposed |
| An agent as a part of a flow | The same |
| Speakers in Home Assistant | Put off, number 33 in the [plan](../../plan/README.md#later) |
| Listening without a button | Put off, number 34 |
| Saving sound from a flow, such as a message to somebody | Not thought about yet |
| The same sound in several rooms at exactly the same time | Nothing keeps browsers in time with each other, and the shared speaker does not either |

## The page

A tab "Overview" on the page Speech, first of the tabs. It is a drawing of **objects**, in a column for each part of the way that sound takes. The heading of a column is what people call the type, and each box is one object with its name.

This is an example with made-up objects:

```mermaid
flowchart LR
  subgraph Microphones
    A["Tablet in the kitchen"]
    B["Ask the house"]
  end
  subgraph Speech to text
    C["Kitchen hears"]
  end
  subgraph Used by
    D["Flow: Evening"]
  end
  subgraph Text to speech
    E["Anna, cheerful"]
    G["Doorbell voice<br>not linked to anything"]
  end
  subgraph Speakers
    H["Ask the house"]
    I["All browsers"]
  end
  B ==> C --> D --> E ==> H
```

- **It shows what is there and how it is linked,** also across flows, which no single flow does.
- **It is alive:** a line glows while sound goes through it, and what fails is red with the reason.
- **What is not linked to anything is seen at once,** which is the usual reason for silence.
- **The models are below,** with whether each is loaded, and a line to the objects that use it.
- **A click on an object leads to it:** its flow, its voice or its model. The type name is in its tooltip, for those who make flows.
- **A column with nothing in it is still there,** and says what belongs in it and how one is made. The page then also explains the types.
- **It uses the [drawing area](drawing-area.md)** of F1, and the links and types that are there already.

It is not in the Explorer, since that one shows programs and objects of any type, and knows neither models nor voices.

## Decided

The owner, 2026-12-31: it is a tab on the page Speech, and it only shows. Links are made in flows.

## To decide

| Question | Suggested answer |
| --- | --- |
| Is video in it too? | No. A camera and where it is seen is one line, and the flow shows it |
