import { edge, formatsOf, type Format } from "../types/format.ts";
import { gap, leastSize, rowStep } from "../types/grid.ts";
import { icons } from "../types/icons.ts";

/** How many rows of the grid are seen without scrolling. */
export const rowsOnScreen = ({ height }: Format) => Math.floor((height - 2 * edge + gap) / rowStep);

const formatLines = (["phone", "tablet", "computer"] as const).flatMap((screen) => formatsOf(screen).map((format) => `- ${screen}, ${format.name}: ${format.columns} columns, ${rowsOnScreen(format)} rows on the first screen`));

/** What an agent reads before it makes a dashboard. The examples are one card on each line, and a test saves them all. */
export const dashboardGuide = `# Dashboards

A dashboard is a page of cards that the user looks at and controls the home with, such as on a tablet on the wall. It is made for one screen and format, and is made larger or smaller as a whole until it fits.

## How to work

1. Find the real objects with find_objects, and read them with read_objects to see their outputs, inputs and calls. Never guess an ID or a port.
2. Ask the user which screen it is for if you do not know. Take a tablet or a phone in the format that begins the list when they do not care.
3. Save it with save_dashboard. All problems are said at once. Correct them, and save again.
4. Give the user the address that you get. The dashboard is seen at once, and the user can bring back what was there before you changed it.

To change one, read it with read_dashboard, keep the cards that are to stay with their keys, and send the whole list with the version that you read.

## Screens and formats

The first format of each screen is the usual one. 16:10 is lying, and 10:16 is upright.

${formatLines.join("\n")}

What is below the first screen is reached by scrolling, which a dashboard on a wall should not need.

## The grid

x and y are counted from 0 at the top left, and x + width can be at most the number of columns. All are whole numbers. A row is low, ${rowStep} pixels with the space between the cards, and a column is about 40 pixels wide on a tablet and a computer, and about 25 on a phone. No cards overlap, and each is at least ${leastSize} wide and high. Space between the cards is there already, so put them edge to edge.

Good sizes:

- heading: the whole width, or that of the cards below it, and 4 high
- object: 12 wide and 12 high with its name and three ports. A switch or a value takes 2 rows and a slider 3, so one port fits in 6 high, and a switch with a slider in 9. 16 wide on a phone
- value: 8 wide and 8 high, with the value and its last day
- page-link: 8 wide and 4 high, or 8 high with an icon above the text
- group: the whole width, and 6 high. It grows by itself to have room for what it finds, and pushes down what is below

Put what belongs together below a heading, such as a room. Put what is used most at the top left. Few cards that matter are better than all there are.

## Cards

Each card has type, x, y, width and height. key is made for you when it is left out.

object: one object with its controls and values. ports chooses which, by name, among inputs, outputs, and calls without arguments, in that order. An input and an output with the same name are one, which shows the value and changes it. Without ports, the card has the three that matter most, which is usually right. name replaces the name of the object. hides can have "heading".

{"type":"object","object":"home-assistant/device/ceiling","x":0,"y":4,"width":12,"height":12}
{"type":"object","object":"home-assistant/device/ceiling","name":"Above the table","ports":["on"],"x":12,"y":4,"width":12,"height":8}

value: one output in large text, with a graph of its last day. hidesGraph leaves the graph out. gauge shows a number between two limits instead.

{"type":"value","object":"home-assistant/device/meter","output":"power","x":24,"y":4,"width":8,"height":8}
{"type":"value","object":"home-assistant/device/meter","output":"power","name":"Power","gauge":{"min":0,"max":5000},"x":24,"y":12,"width":8,"height":8}

heading: a text without a box.

{"type":"heading","text":"Kitchen","x":0,"y":0,"width":32,"height":4}

page-link: a button that leads to another dashboard, another place in F1 or a page on the web. A dashboard with the ID dashboard/board-3 is at #/dashboard/board-3. textSize can be small, large or largest. icon can be ${Object.keys(icons).join(", ")}.

{"type":"page-link","to":"#/dashboard/board-3","name":"Upstairs","icon":"stairs","x":0,"y":20,"width":8,"height":4}
{"type":"page-link","to":"https://www.example.com","name":"News","x":8,"y":20,"width":8,"height":4}

group: finds its objects by itself, so that a new lamp comes by itself. find has at least one of type (a shared type with its version, such as light@1, sensor@1 or climate@1), owner (a plugin, such as home-assistant), tags (a value for each, such as {"room":"Kitchen"}) and flow (the ID of a flow). All must fit. each is the size of the card of one object, and can have ports, by the names that people read, such as "On". headings is the name of a tag, such as room, and makes a heading for each of its values. leavesOut is a list of IDs.

{"type":"group","find":{"type":"light@1","tags":{"room":"Kitchen"}},"each":{"width":8,"height":8},"x":0,"y":24,"width":32,"height":6}
{"type":"group","name":"All lamps","find":{"type":"light@1"},"each":{"width":8,"height":8,"ports":["On"]},"headings":"room","x":0,"y":30,"width":32,"height":6}
`;
