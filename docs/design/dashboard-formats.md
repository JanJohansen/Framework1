# Dashboards in a format design

A dashboard is made for a format, such as 16:10 lying, and looks the same on every screen. The owner's idea, who approved this 2026-12-27. It belongs to the design of [dashboards](dashboards.md).

## Why

The columns of a dashboard used to follow the width of the screen, while the rows were always 17 pixels. A dashboard was therefore flatter on a wide screen than on a narrow one, and how much fitted depended on the resolution. The lines in the editor were right only for the exact sizes that they were named after. The tablet of the owner, a Galaxy Tab A9+, has the format 16:10, which had no line for a tablet.

## A format

| Made for | Formats, lying or upright | Drawn as wide as | Columns |
| --- | --- | --- | --- |
| Computer | 16:9, 16:10 | 1920, upright 1080 or 1200 | 48, upright 27 or 30 |
| Tablet | 16:10, 16:9, 4:3 | 1280, upright 800, 720 or 960 | 32, upright 20, 18 or 24 |
| Phone | 19.5:9, 16:9 | 390 or 360 upright, 844 or 640 lying | 16 upright, 32 or 24 lying |

- **It is chosen in the panel at the right,** which is there as soon as a dashboard is made: the screen, the format and the direction. With fewer columns than before, the cards are placed again in the order that they are read. A tablet begins as 16:10 lying, a computer as 16:9 lying and a phone as 19.5:9 upright.
- **The resolution makes no difference.** Two screens of the same format show the same.
- **It is saved as `format` in the [layout](dashboards.md#the-objects),** as the width and the height to each other, so `16:10` is lying and `10:16` is upright. The plugin server refuses one that the screen does not have.

## Scaling

- **The dashboard is drawn at the width in the table, and then made larger or smaller as a whole** until it fills the width that there is. Texts, buttons and graphs follow, as in a picture. Nothing is cut off on one screen that is seen on another.
- **With another format than the one it is made for,** the width is filled. A screen that is higher has empty room at the bottom, and one that is lower scrolls.
- **Below about 60 % of its size, it could not be read or used.** The cards then keep their real size and are placed again, so a dashboard for a computer has its cards below each other on a phone.
- **The edge around the cards is scaled too.** It is 12 pixels before that. What ends on the first screen does not make it scroll, also when it goes into the lower edge.
- **It is one `scale` in CSS around all the cards,** so no card has to know about it. Only what calculates with the place of the mouse must take it into account, which the [guide for plugin developers](../plugin-guide.md) says.
- **The page decides itself whether there is a scroll bar.** The bar makes the dashboard narrower and so lower, and the browser would then take it away again, and so on for ever.

## Editing

- **The editor shows a sheet in the chosen format,** as large as there is room for between the panels, so that all of the first screen is seen. It is not made smaller than 60 % because of the height, and then goes on below. What is on the sheet is what is seen without scrolling when the dashboard fills the screen.
- **A dashboard can go on below the sheet.** A line shows where the first screen ends, and there is only one line, since there is only one format.
- **The menus of the browser take some of the height.** The sheet is right when they are hidden with [the button in the top bar](main-frame.md#decided-by-the-owner).

## Dashboards that exist

They keep their cards and places. Each gets the format that its screen begins with, and one opens it and checks where the line is.
