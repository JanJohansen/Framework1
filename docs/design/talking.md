# Talking from a dashboard design

**Proposed 2026-12-31, and nothing of it is built.** The owner wants a button on a dashboard that is pressed to talk to a flow, or to an agent through a flow. It builds on [speech](speech.md). The suggested answers to what must be decided are at the [end](#to-decide).

## What is missing today

- **The microphone in a flow belongs to one browser.** "This browser" is the one where the flow was made. Its button is at the top of the page while a flow uses it, and not on a dashboard. A tablet on the wall would need links of its own.
- **A flow cannot talk to an agent.** The call "Send" of an agent is only for administrators, which a link cannot make, and the agent has no output with its answer.
- **Agents 1 and Home 1 are two programs,** and neither has the objects of the other.

## The talk button

A new block in Audio, "Talk button", which is an object that can be on any number of dashboards.

| Port | What it is |
| --- | --- |
| `microphone`, output | What is said while the button is held, on whichever browser that is |
| `isTalking`, output | Whether somebody holds it |
| `speaker`, input | What is to be heard. It is played in the browser that held the button last |

```mermaid
flowchart LR
  subgraph Dashboard on any tablet
    B[Talk button]
  end
  B -- microphone --> L[Speech to text]
  L -- heard --> F[The rest of the flow, or an agent]
  F -- a text --> S[Text to speech]
  S -- sound --> B
```

- **The flow is made once,** and every tablet with the dashboard can use it.
- **The answer comes where the question was asked,** and nowhere else.
- **One at a time.** Whoever holds the button while somebody else does is told that it is in use.
- **On the card** it is a large button that glows with the volume while one talks, and that shows when the answer is being made and heard. What was heard can be shown below it.
- **Guests can use it.** Only the flow decides what it does.

A flow can already do something with it without an agent, such as comparing what was heard with "good night" and turning the lamps off.

## An agent in a flow

A block "Agent" in the flow, where one agent is chosen.

| Port | What it is |
| --- | --- |
| `ask`, call | Gives the agent a text |
| `answered`, event | Its whole answer, as text |
| `isWorking`, output | Whether it is thinking |

- **An administrator makes the block,** and that is what allows flows to talk to this agent. No other agent can be reached that way.
- **Everybody who can press the button can then tell the agent something.** The agent keeps its permission mode, and what it asks permission for is still asked in Agents 1. An agent for this should have few permissions.
- **Home 1 connects to Agents 1** with an address and a key, as Speech in one app uses the models of another. A plugin in Home 1 then has the agents that have been shared as objects, so that they can be used in the flows and dashboards of the home.

## The order

1. The talk button, which is useful alone.
2. The agent in a flow, inside Agents 1.
3. The connection from Home 1 to Agents 1.

## To decide

| Question | Suggested answer |
| --- | --- |
| Is the button an object of its own, which works on every tablet? | Yes, instead of a card for the microphone of one browser |
| Where are the flow and the dashboard, when they use an agent: in Home 1 with a connection to Agents 1, or in Agents 1? | In Home 1, since the tablets are there |
| Hold to talk, or also press once and be heard until one is silent? | Hold at first. The other needs a model that hears when somebody stops, and belongs with listening without a button |
