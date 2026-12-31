# Talking from a dashboard design

**Proposed 2026-12-31, and nothing of it is built.** The owner wants a button on a dashboard that is pressed to talk to a flow, or to an agent through a flow. It builds on [speech](speech.md). Everything in it is F1 objects, as the owner wants, so that each part can be used in any flow, card, script or plugin. What the owner has answered, and what is still to be decided, is at the [end](#decided).

## Types and objects

An **object type** says what something is and which ports it has. An **object** is one of them that exists, with an ID and a name, and is what one links in a flow: an instance of its type. Every table and drawing here says which of the two it means. "Instance" by itself is a copy of a plugin in the [glossary](../../GLOSSARY.md), so it is not used here.

### Object types

| Object type | People call it | Inputs and calls | Outputs | Exists |
| --- | --- | --- | --- | --- |
| `speech.browser@1` | Browser with sound | `speaker`, a stream | `microphone`, a stream, and `isTalking` | Yes |
| `speech.listener@1` | Speech to text | `audio`, a stream, and `model` | `heard`, an event with the text, `isListening` and `model` | Yes |
| `speech.speaker@1` | Text to speech | `say`, `stop`, and `model`, `voice`, `style`, `language` | `audio`, a stream, `isSpeaking`, `finished`, and the same four | Yes |
| `speech.snippet@1` | Snippet | `say`, `stop` | `audio`, a stream, `isSpeaking`, `finished` | Yes |
| `speech.shared-microphone@1` | Shared microphone | `hold`, `letGo`, and `answer`, a stream | `microphone`, a stream, `isTalking`, and `browser`, who talks or talked last | **New** |
| `speech.shared-speaker@1` | Shared speaker | `speaker`, a stream | `isPlaying` | **New** |
| `orchestrator.member@1` | Agent | `send` and others, all only for administrators | `definition`, `folder`, `mode` and others | Yes, and gets [new ports](#an-agent-in-a-flow) |

### Objects

| Object type | Objects of it | Who makes them |
| --- | --- | --- |
| `speech.browser@1` | One for each browser that is open, `<client>/sound`, such as that of the tablet in the kitchen and that of a phone | They are there by themselves |
| `speech.listener@1`, `speech.speaker@1`, `speech.snippet@1` | As many as one wants, such as "Kitchen hears" and "Anna, cheerful" | Somebody, in a flow or on the page Speech |
| `speech.shared-microphone@1` | One for each purpose, such as "Ask the house" and "Call everybody" | Somebody, in a flow or on the page Speech |
| `speech.shared-speaker@1` | One, `speech/all-browsers`, "All browsers" | It is there by itself |
| `orchestrator.member@1` | One for each agent, such as `orchestrator/member-3` | Somebody, on the page Agents |

## A microphone from anywhere, and a speaker to anywhere

Each browser has a microphone and a speaker of its own already, as one object. The two new types lie above those, and use them.

- **A shared microphone** is whichever browser somebody talks in. On a dashboard it is a large button that is held. Pressing it calls `hold` with the browser's own object, and the shared microphone then passes on the `microphone` of that one. What comes to `answer` is sent to the `speaker` of the same browser, so the answer is heard where the question was asked and nowhere else.
- **The shared speaker** sends what it gets to the `speaker` of every browser that is open. That is a broadcast.

This is a flow with **objects**, with the type of each below its name:

```mermaid
flowchart LR
  subgraph each["Objects that each browser has"]
    K["Tablet in the kitchen<br>speech.browser@1"]
    H["Phone<br>speech.browser@1"]
  end
  M["Ask the house<br>speech.shared-microphone@1"]
  L["Kitchen hears<br>speech.listener@1"]
  F["The rest of the flow, or an agent"]
  S["Anna, cheerful<br>speech.speaker@1"]
  K -. "microphone, while it is held there" .-> M
  H -. "microphone, while it is held there" .-> M
  M -- "microphone → audio" --> L
  L -- heard --> F
  F -- say --> S
  S -- "audio → answer" --> M
  M -. "speaker, of the one that asked" .-> K
```

The whole lines are links that somebody makes. The dotted ones are made by the shared microphone itself.

A broadcast needs one link and no model, since the voice itself is passed on:

```mermaid
flowchart LR
  C["Call everybody<br>speech.shared-microphone@1"] -- "microphone → speaker" --> A["All browsers<br>speech.shared-speaker@1"]
  A -. speaker .-> K["Tablet in the kitchen<br>speech.browser@1"]
  A -. speaker .-> H["Phone<br>speech.browser@1"]
```

- **There are several shared microphones, and not one for everything.** What is linked to one hears all that is said in it. With only one, a flow could not tell a question to an agent from a message to everybody.
- **One at a time.** Whoever holds the button while somebody else does is told who has it.
- **On the card** the button glows with the volume while one talks, and shows when an answer is being made and heard.
- **Everybody can use it,** guests too. Only the flow decides what it does. Without any agent, it can compare what was heard with "good night" and turn the lamps off.
- **Any program can use them.** A script can say something in all browsers, and a physical button can later call `hold` with a microphone of its own type.

What limits it:

- A browser that has not been clicked in since the page was opened stays silent, which browsers demand. A tablet on the wall must be touched once.
- A browser with a page that has neither HTTPS nor `localhost` has no object today, since it gives no microphone. It could play, so it should get an object that has only the speaker, or broadcasts will not reach it.
- A stream input has [one sender at a time](protocol.md#streams). A browser that is playing something from another flow is passed over by a broadcast.
- The microphone is opened when the button is pressed, so the first word must not be lost on the way. That is tried first when it is built.

## What is not an object today

| What | What it is now | Should it be an object? |
| --- | --- | --- |
| The button for talking at an agent's conversation, `TalkButton` | A template of the UI, which sends the sound to `speech/studio` and gets the text back | No. The text belongs in the field of the one who talks, to be corrected, and nobody else should get it. The template can be used by any plugin already |
| How answers are read aloud: model, voice, style and language | Saved in each browser, and seen by nothing else | **Yes,** as inputs and outputs of `speech.browser@1`, the same four as text to speech has. A flow can then use the voice of the browser, and an administrator can set that of a tablet from elsewhere |
| `ReadAloud`, the button that turns reading aloud on | A template of the UI | No, but whether it is on could be one more port of the browser |
| What an agent answers | Entries in its session, on `agent@1`, as JSON for its page | **Yes,** as an event of the agent. See below |
| The programs that run the models, and the other computer | Inside the plugin. Each model is an object, `speech.model@1`, which says whether it is ready or elsewhere | Not now. The model says what a flow needs to know |
| A recording that is not saved as a voice | Inside the plugin, and soon forgotten | No |

## An agent in a flow

An agent is an object already, of the type `orchestrator.member@1`. It gets what a flow needs, instead of a block that stands for it:

| New port of `orchestrator.member@1` | What it is |
| --- | --- |
| `ask`, call | Gives the agent a text. It is refused unless `canBeAsked` is on |
| `answered`, event | Its whole answer, as text |
| `isWorking`, state | Whether it is thinking |
| `canBeAsked`, state | Whether flows may talk to it. It is off, and only an administrator turns it on |

With **objects**:

```mermaid
flowchart LR
  M["Ask the house<br>speech.shared-microphone@1"] -- "microphone → audio" --> L["Kitchen hears<br>speech.listener@1"]
  L -- "heard → ask" --> G["House agent<br>orchestrator.member@1"]
  G -- "answered → say" --> S["Anna, cheerful<br>speech.speaker@1"]
  S -- "audio → answer" --> M
```

- **Everybody who can press the button can then tell the agent something.** It keeps its permission mode, and asks for permission on the page Agents as it does now. An agent for this should have few permissions.
- **Two who ask at once share one conversation,** since it is one agent.

### The agents in Home 1

The owner wants the objects of the agents in the flows of Home 1, by enabling the plugins there. `"apps"` in `f1-plugin.json` only says which apps a plugin is compatible with, as the owner explained 2026-12-31, so `"home"` is added to it. That is nearly all:

| What | Change |
| --- | --- |
| `orchestrator`, `pi` and `simple-harness` | `"apps": ["orchestrator", "home"]` |
| Where Home 1 looks for plugins | It looks in `apps/home/plugins` and `plugins`, and these three are in `apps/orchestrator/plugins`. Either they move to `plugins`, or Home 1 looks there too |
| Whether they are used | They are not approved from the start in Home 1. An administrator adds them in Admin |
| The computer that Home 1 runs on | A model that it can reach. `simple-harness` needs no more, while Pi must be installed there |

- **The types are the same in both apps, and the objects are not.** Home 1 gets agents of its own, which run on its computer and know nothing of those in Agents 1.
- **The commands of an agent run on the computer of Home 1,** in the container on the server. That is a reason for few permissions there.
- **The agent does not control the home by itself.** The flow decides what is done with its answer. Giving it the tools of the home is a question of its own, since it changes what F1 may do in the home.
- **Agents that are shared between apps** are for later, with a gateway that defines what is exposed to and from the local app. It is number 37 in the [plan](../../plan/README.md#later).

## Decided

The owner, 2026-12-31:

- The button is an object that works on every tablet, and is held at first.
- Each browser has a microphone and a speaker, and there is also a microphone from anywhere and a speaker to anywhere, for broadcasts.
- The agents come to Home 1 by enabling their plugins there. Communication between F1 apps is for later, through a gateway.
- The design is agreed before anything is built.

## To decide

| Question | Suggested answer |
| --- | --- |
| One shared microphone for everything, or one for each purpose? | One for each purpose, of the same type |
| Is one shared speaker, to all browsers, enough at first? | Yes. One for some browsers, such as those upstairs, can be an object of the same type later |
| Does how answers are read aloud become ports of the browser's object? | Yes |
| Do the three agent plugins move to `plugins`, or does Home 1 also look in the folder of Agents 1? | They move, with their SDK. `apps` is for [what belongs to one app](framework-and-apps.md), and these then belong to two |
| May flows talk to an agent only when an administrator has turned it on for that agent? | Yes |
| Does an agent in Home 1 get tools to control the home? | Not at first. The flow acts on the answer |
