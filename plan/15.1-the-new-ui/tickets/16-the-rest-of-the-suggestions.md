# 16: The rest of the suggestions

**What to build:** numbers 4, 7, 8, 11, 16, 20 and 21 of [ticket 11](11-the-pages-as-a-user-sees-them.md).

**Blocked by:** 14

- [x] 4: "Show only the dashboard" has an icon that is unlike the one that hides the menus of the browser
- [x] 7: a card that is added gets the height that it needs, and "Fit to its content" is a button in its details
- [x] 8: when no flow is open, the page shows the flows with their status, those that have stopped first
- [x] 11: "Available" and the signal strength are last, in a card "Connection"
- [x] 16: the room that everything takes together is above the list in Recording
- [x] 20: a browser has the name from Admin everywhere, and the other in About
- [x] 21: on a phone, the footer is hidden while F1 is connected and nothing fails, and the bell is in the top bar

**As built:**

- 4: the icon is four arrows that point outwards, and inwards to come back.
- 7: a new card gets its height, and is then put in the first place that has room for it. When one that is there already is fitted, those below it move down.
- 8: F1 still opens the flow that was open last, so the list is seen in a new browser, and when that flow is gone.
- 11: they are `group: "connection"`, which any plugin can use. A new card on a dashboard shows neither.
- 16: "in the end" is left out there too until it is known of something.
- 20: only a browser that nobody has named is called what it says about itself, such as "Windows, Edge".
- 21: the footer comes back while there is no connection, or while a plugin or a harness of agents fails.
