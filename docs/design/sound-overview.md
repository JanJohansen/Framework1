# Audio overview page

A page that visualizes the audio objects of F1, where they run and how they are linked. The owner asked for it 2026-12-31. How far it is implemented is in the [plan](../../plan/README.md). The objects are designed in [audio routing](talking.md), and the diagrams show that design, also with the agents of its [last part](talking.md#agents-in-flows).

In both diagrams, the outer boxes are **runtime boundaries**: the browser, the F1 server with one process for each plugin, and the process that runs the models. The browser is drawn on both sides, since it is both source and destination. The plugin `audio` is drawn twice for the same reason. Thick lines are audio streams, thin lines are events, and dotted lines are what goes outside of links.

## Object types

Each box is an **object type** with its main ports, inside the process that owns its instances. Everything that can be linked to a group can also be linked directly to a browser.

```mermaid
flowchart LR
  subgraph browserIn["Browser: source"]
    B1["audio.browser@1<br>microphone"]
  end
  subgraph server["F1 server"]
    subgraph audioIn["Plugin audio"]
      R["audio.global-push-to-talk@1<br>microphone, reply"]
      PL["audio.player@1<br>audio"]
    end
    subgraph speech["Plugin speech"]
      L["speech.speech-to-text@1<br>audio, heard"]
      S["speech.text-to-speech@1<br>say, audio"]
      N["speech.snippet@1<br>say, audio"]
    end
    subgraph logic["Plugin flow"]
      F["flow.compare@1, flow.script@1,<br>flow.notifications@1 and others"]
    end
    subgraph agents["Plugin orchestrator"]
      A["orchestrator.member@1<br>send, answered"]
    end
    subgraph audioOut["Plugin audio"]
      G["audio.speaker-group@1<br>audio, announcement, alarm"]
    end
  end
  subgraph models["Model process, Python, on this or another computer"]
    M["Speech models"]
  end
  subgraph browserOut["Browser: destination"]
    B2["audio.browser@1<br>audio, announcement, alarm"]
  end
  B1 ==> R
  B1 ==> L
  R ==> L
  L -- heard --> F
  L -- heard --> A
  F -- send --> A
  F -- say --> S
  F -- say --> N
  F -- play --> PL
  A -- answered --> S
  S == reply ==> R
  R ==> B2
  S ==> G
  N ==> G
  PL ==> G
  G ==> B2
  speech -.- models
```

## Instances

Each box is an **instance**, with its name and type. It shows more than the page does, where what is not an audio object is a line of text in a box. The example has two flows: a question to an agent, asked on the kitchen tablet, and an alarm that is played in all browsers.

```mermaid
flowchart LR
  subgraph tabletIn["Browser: Kitchen tablet"]
    K1["Kitchen tablet<br>audio.browser@1"]
  end
  subgraph server["F1 server"]
    subgraph audioIn["Plugin audio"]
      R["Ask the house<br>audio.global-push-to-talk@1"]
      P["Siren<br>audio.player@1"]
    end
    subgraph speech["Plugin speech"]
      L["House hears<br>speech.speech-to-text@1"]
      S["Anna<br>speech.text-to-speech@1"]
    end
    subgraph logic["Plugin flow"]
      N["Notifications<br>flow.notifications@1"]
    end
    subgraph agents["Plugin orchestrator"]
      A["House agent<br>orchestrator.member@1"]
    end
    subgraph audioOut["Plugin audio"]
      G["All browsers<br>audio.speaker-group@1"]
    end
  end
  subgraph tabletOut["Browser: Kitchen tablet"]
    K2["Kitchen tablet<br>audio.browser@1"]
  end
  subgraph phoneOut["Browser: Phone"]
    H2["Phone<br>audio.browser@1"]
  end
  K1 == microphone ==> R
  R == "microphone → audio" ==> L
  L -- "heard → send" --> A
  A -- "answered → say" --> S
  S == "audio → reply" ==> R
  R == "reply → announcement" ==> K2
  N -- "alarmArrived → play" --> P
  P == "audio → alarm" ==> G
  G == alarm ==> K2
  G == alarm ==> H2
```

## What runs where

| Runtime | What runs there | Notes |
| --- | --- | --- |
| **Browser** | The page is a client. It owns its instance of `audio.browser@1`, records the microphone, and mixes and plays audio | The type is defined by the plugin `audio`. The instance exists while the page is connected |
| **F1 server, hub** | Routes every link, and passes every audio stream on between clients | It never converts or mixes audio |
| **F1 server, plugin processes** | `audio`, `speech`, `flow` and `orchestrator`, one process each. Scripts of flows run in worker threads of `flow` | Each is a client of the hub and owns its instances |
| **Model process** | The speech models, in Python, started by `speech` | It is no F1 client. With an address in `speech/settings`, the models run on another computer. `speech.model@1` instances are owned by `speech` and report their state |

Not in the diagrams: `speech.voice@1` and `speech.model@1`, which are referenced by the inputs `voice` and `model` and not linked, and the UI templates `TalkButton` and `ReadAloud`, which call `speech/studio` from the page.

## The page

A tab "Overview" on the page Audio of the plugin `audio`, read-only. Speaker groups and audio files are on the same page. It draws the **instances** that exist, laid out as in the second diagram: browsers as sources at the left, the F1 server with a boundary for each plugin in the middle, and browsers as destinations at the right. The owner of each instance, which F1 knows, decides its boundary.

- **Each box** has the name of the instance and its type. The tooltip has the ID.
- **Links across all flows** are shown together, which no single flow does.
- **Only audio objects have boxes.** What is linked to one and is no audio object, such as a button, a script or an agent, is a line of text in its box: the port, the object and the flow, such as "Play: Notifications, in the flow Alarms". It is a link to the flow, or to the object in the Explorer when it is in no flow, and lights up when an event goes through. The owner found the overview cluttered by the others, 2027-01-01.
- **Dotted lines** go from a group to its members, and between a router and the browser that talked last.
- **Live state:** a link is highlighted while something is played or said through it, and errors are red with the message.
- **Unlinked instances** say which port is not linked, the usual reason for silence.
- **The model process** is below, with the state of each model and the instances that reference it. With an address in `speech/settings`, its title says that the models run on another computer.
- **Clicking an instance** opens the flow where it is linked, with a choice when there are several. One that is in no flow opens on the page Audio or Speech, and a model on the tab Models.
- **The view is in the [address](main-frame.md#the-address-shows-the-same-view).** On a phone, it begins at the left and at a readable size.
- **A type without instances** is listed in its boundary, with how to create one.
- It is built on the [drawing area](drawing-area.md) and the existing subscriptions to links and types.

It is not part of the Explorer, which is generic and knows neither models nor voices.

## Not supported

| What | Status |
| --- | --- |
| Agents linked in flows | [Designed](talking.md#agents-in-flows) |
| Speakers in Home Assistant | Later, number 33 in the [plan](../../plan/README.md#later) |
| Voice activation | Later, number 34 |
| Recording a stream to a file | Not designed |
| Synchronized playback on several devices | Not designed |

## Decided

The owner, 2026-12-31: a tab, read-only, without video. It is on a new page Audio, and not on the page Speech as first agreed, since the plugin `audio` came later. Diagrams show runtime boundaries, and say whether they show types or instances.
