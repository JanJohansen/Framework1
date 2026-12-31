# Overview of the sound design

How all that has to do with sound in F1 fits together, and a proposal for a page that shows it as it is right now. The owner asked for the big picture, 2026-12-31. The page is **proposed, and not built**.

## The big picture today

```mermaid
flowchart LR
  subgraph Browser
    M[Microphone, while the button is held]
    P[Speaker]
    T[Talking to an agent, and Read aloud]
  end
  subgraph F1 with the plugin Speech
    L[Speech to text]
    S[Text to speech]
    N[Snippet]
    V[(Voices)]
  end
  subgraph The computer that runs the models
    H[Models that hear]
    K[Models that speak]
  end
  F[Flows]
  M -- sound --> L -- text --> F
  F -- text --> S -- sound --> P
  F -- say it --> N -- sound --> P
  L -.- H
  S -.- K
  N -.- K
  V -.- K
  T -.- H
  T -.- K
```

- **There are two types of lines.** Sound goes on streams between objects, and what was said goes as text. Only text can be used by the other blocks of a flow.
- **The objects are not the models.** Each text to speech is a choice of model, voice and style, and many of them can use the same model. That computer can be another one, as the PC with the graphics card is for the server.
- **Talking to an agent goes beside the flows.** The button at the conversation and Read aloud use the models directly, with the voice that each browser has chosen.

## What the picture shows is missing

| What | Where it stands |
| --- | --- |
| A microphone that is not one certain browser | [Talking from a dashboard](talking.md), proposed |
| An agent as a part of a flow | The same |
| Speakers in Home Assistant | Put off, number 33 in the [plan](../../plan/README.md#later) |
| Listening without a button | Put off, number 34 |
| Saving sound from a flow, such as a message to somebody | Not thought about yet |
| One text to several speakers at once | It works, with a link to each, but nothing keeps them in time with each other |

## The page

A tab "Overview" on the page Speech, first of the tabs. It is a drawing in columns, from the left: microphones, speech to text, what uses the text, text to speech and snippets, and speakers. The models are below, with a line to whatever uses them.

- **It shows what is there and how it is linked,** also across flows, which no single flow does.
- **It is alive:** a line glows while sound goes through it, a model shows whether it is loaded, and what fails is red with the reason.
- **What is not linked to anything is seen at once,** which is the usual reason for silence.
- **A click leads to it:** the flow, the voice or the model. Nothing is linked in the drawing itself, since that is what flows are for.
- **It uses the [drawing area](drawing-area.md)** of F1, and the links and types that are there already.

It is not in the Explorer, since that one shows programs and objects of any type, and knows neither models nor voices.

## To decide

| Question | Suggested answer |
| --- | --- |
| Is it a tab on the page Speech? | Yes |
| Does it only show, or can one link in it? | Only show |
| Is video in it too? | No. A camera and where it is seen is one line, and the flow shows it |
