# The History plugin

Three pages about what F1 has recorded: **Browse**, where several values are seen below the same axis of time, **Recording**, where an administrator decides what is recorded, and **Policies**, about how long it is kept, how much room it takes, and what is fetched from before. What a history consists of, and how it is stored, is in the [Core DB](core-db.md#history). The words are in the [glossary](../../GLOSSARY.md).

## What is where

| Where | What |
| --- | --- |
| **Core** | Deciding whether each output is recorded and which policy applies, recording it, storing it, compacting and deleting it with age, the policies with their ages, answering questions about it, deleting it, and saying [how much room each output takes](core-db.md#how-much-room-it-takes) |
| **Framework SDK** | Asking for history, turning entries into what is drawn, and the common words and colours |
| **History plugin** | The three pages. It has no plugin server and stores nothing |
| **Explorer** | The clock at each output and the [window](explorer.md#the-history-of-an-output) for that one output, with how it is recorded |
| **Flow plugin** | The node that shows a graph |

- **The core records, because it must go on whatever happens to a plugin.** When a plugin is disabled, edited or fails, nobody should lose what happens in the home meanwhile. The recorder is also on the way of every change, where only the core is.
- **Everything that has to do with looking at it is in plugins,** so another plugin can show history in its own way. It uses the same requests as this one, and has no advantage or disadvantage.
- **The Explorer keeps its window,** since one wants to see what a value has been where the value is. "Open in History" in it leads to the browser. The Explorer does not know the plugin: the button is the [template](object-ui.md) `HistoryLink` from `@f1/history-sdk`, and it is gone when the plugin is disabled.

## Browse

- **The list at the left has every output that there is history of,** also of objects that are gone. It is filtered by a search, the room, and the type of value: number, boolean, choice, text, event or other. Up to eight are shown at a time, as there are that many colours that can be told apart.
- **Numbers with the same unit share a graph.** Everything else has a row of its own: true and false, choices and texts are bands, and events are marks. A number that is compacted has a pale area from the lowest to the highest.
- **Above the drawing is each output,** with a summary of the period, or what it was at the moment that is pointed at with the mouse, a finger or the arrow keys.
- **Dragging with the mouse zooms to a part.** There are also buttons, the wheel with Ctrl held, which is what two fingers on a touchpad do, and the keys plus and minus. The wheel alone scrolls the page.
- **When the period ends now, it follows what happens.** Going back stops that, and "Now" starts it again.
- **The log has the events, and the changes of what is not a number,** the latest first, with the time, the object, the port and the value. The switch "Numbers" adds the numbers, which would otherwise hide everything else. Where F1 has summed them up, a line has the average, the lowest and the highest of a time. It says so when changes in the period are only summed up, or are too many to be there.
- **The log is exported as it is on the page.** JSON Lines has each value as F1 has it, for programs. CSV has the words of the page, for a spreadsheet, and an apostrophe before a text that the spreadsheet would run as a formula. A number has its unit in a column of its own, so that one can calculate with it. The times in both are in UTC.
- **A faint line is where a new date begins,** unless the days are so close that the lines would hide the rest. The window of the Explorer and the graph in a flow have it too.
- About 800 entries are fetched for each output, and F1 compacts the rest. Zooming in fetches the details.

## Recording

- **It is only the list of objects,** as the owner decided 2026-12-26, since one chooses here and seldom needs the rest.
- **It has a search and filters,** and can be sorted by what takes the most now or in the end. An object that is opened has the choice for the whole object and for each output, with who has decided it and the policy that it is kept by. Its history can be deleted, also when the object is gone.
- **Only administrators choose,** here and under Policies. Everybody else sees the same without the controls.

## Policies

- **The top says how many outputs are recorded, how much room they take, and about how much they will take in the end.** What nobody can tell yet counts as what it takes now, and the page says for how many that is.
- **Policies** lists the three [policies](core-db.md#policies) with what a compacted entry has, how much is recorded with each, and their ages, which are changed there.
- **Earlier history** says how far F1 is with [asking the plugins](core-db.md#earlier-history): a bar with how many outputs are done while it goes on, and afterwards that everything is fetched, and when. It also says which outputs could not be fetched and why, and which wait for a plugin that does not answer. An administrator can have everything that F1 does not know fetched again, and the page says when there is a reason to. A graph does not show what came from a plugin, since it is the same value from the same place.
- **Who decides** has the rules: who chooses what is recorded, which choice counts, and that how long it is kept follows from the type of value.
- **Whole types** has a choice for all objects with a type: recorded or not.

## The address

What is seen is in the [address](main-frame.md#the-address-shows-the-same-view), as names with values. What is as usual is left out:

```
#/history/browse:show=hue/lamp-3.on,hue/sensor.temperature:last=week:to=1798272673071
#/history/recording:search=kitchen:which=not:order=end:open=hue/lamp-3
#/history/policies
```

`log=numbers` is there when the log has numbers. `last` is a name such as `hour`, or a number of milliseconds, and `to` is when the period ends if that is not now. Another part, and opening an output from elsewhere, is a step for the back button. Zooming, searching and choosing outputs are not.
