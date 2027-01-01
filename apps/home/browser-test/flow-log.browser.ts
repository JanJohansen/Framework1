// @plugins flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, startFlowHome, type FlowHome } from "./flow-home.ts";

// The block Log: it follows its end, stays where somebody has scrolled to, and can be cleared, zoomed over and copied from. The tests build on each other.
let flows: FlowHome;
let id: string;
const box = `${node("Log")} .box`;
const toEnd = `${node("Log")} .to-end`;

beforeAll(async () => {
  flows = await startFlowHome();
  await flows.create("Hall light");
});
afterAll(async () => {
  await flows.home.stop();
});

const write = (value: unknown) => flows.wall.call(`${id}:calls.write` as never, { value } as never);
const inBox = (expression: string) => flows.page.evaluate(`((box) => ${expression})(document.querySelector(${JSON.stringify(box)}))`);
const untilInBox = (what: string, condition: string) => flows.page.waitUntil(what, `((box) => ${condition})(document.querySelector(${JSON.stringify(box)}))`);
/** Not a text anywhere in the box: between midnight and one, "Line 10" and the time of the line after it read "Line 1000:13:58". */
const untilLast = (text: string) => untilInBox(`the last line to be ${text}`, `box.lastElementChild?.textContent.endsWith(${JSON.stringify(text)})`);
const seesEnd = "box.scrollHeight - box.scrollTop - box.clientHeight <= 2";
const zoom = () => flows.page.evaluate(`document.querySelector(${JSON.stringify(node("Log"))}).getBoundingClientRect().width`) as Promise<number>;

test("it works when the flow is deployed, and follows the lines that come", async () => {
  const { page, add, untilDeployed, wall } = flows;
  await add("Blocks", "Log");
  await page.waitFor(node("Log"), "Works when the flow has been deployed");
  await page.click("button", "Back to 100 %");
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  id = Object.values(await wall.get({ type: "flow.log@1" }))[0]!.id;
  await page.waitFor(box, "No lines yet");
  for (let number = 1; number <= 60; number++) await write(`Line ${number}`);
  await untilLast("Line 60");
  await untilInBox("the end to be seen", seesEnd);
  expect(await inBox("box.scrollTop > 100")).toBe(true);
  expect(await inBox(`/^\\d\\d:\\d\\d:\\d\\d$/.test(box.querySelector("time").textContent)`)).toBe(true);
});

test("the wheel scrolls it without zooming, and new lines then leave it where it is until the user goes back", async () => {
  const { page } = flows;
  const before = await zoom();
  await page.turnWheel(box, -300);
  await page.waitFor(toEnd, "Latest");
  await page.standStill();
  expect(await zoom()).toBe(before);
  const place = await inBox("box.scrollTop");
  await write("Line 61");
  await write("Line 62");
  await page.waitFor(toEnd, "2 new lines");
  expect(await inBox("box.scrollTop")).toBe(place);
  await page.click(toEnd);
  await page.waitUntilGone(toEnd);
  await write("Line 63");
  await untilLast("Line 63");
  await untilInBox("the end to be seen", seesEnd);
  // Scrolling to the end by hand does the same.
  await page.turnWheel(box, -300);
  await page.waitFor(toEnd);
  await page.standStill();
  await page.turnWheel(box, 2000);
  await page.waitUntilGone(toEnd);
});

test("the first small step up from the end counts as scrolling up, and the last one down as being back", async () => {
  const { page } = flows;
  await untilInBox("the end to be seen", seesEnd);
  // As a browser does when it scrolls smoothly: it tells of the wheel, and then of each step.
  await inBox(`new Promise((done) => { box.addEventListener("scroll", () => requestAnimationFrame(() => done(true)), { once: true }); box.dispatchEvent(new WheelEvent("wheel", { deltaY: -300 })); box.scrollTop -= 1; })`);
  await page.waitFor(toEnd, "Latest");
  await inBox("void (box.scrollTop = box.scrollHeight)");
  await page.waitUntilGone(toEnd);
});

test("what is read stays in its place when the first lines are removed", async () => {
  const { page } = flows;
  for (let number = 64; number <= 1000; number++) void write(`Line ${number}`);
  await untilLast("Line 1000");
  await page.turnWheel(box, -3000);
  await page.waitFor(toEnd);
  await page.standStill();
  const firstSeen = `[...box.children].find((line) => line.getBoundingClientRect().bottom > box.getBoundingClientRect().top + 1).textContent.slice(8)`;
  const read = await inBox(firstSeen);
  for (let number = 1001; number <= 1050; number++) void write(`Line ${number}`);
  await page.waitFor(toEnd, "50 new lines");
  await page.standStill();
  expect(await inBox("box.children.length")).toBe(1000);
  expect(await inBox(firstSeen)).toBe(read);
});

test("its text is copied and not the node, and dragging in it does not move the node", async () => {
  const { page, placeOf, count } = flows;
  const before = await placeOf(node("Log"));
  await page.holdMouse(box);
  await page.moveMouse({ x: 60, y: 30 });
  await page.letGoOfMouse();
  expect(await page.evaluate("getSelection().toString().length")).toBeGreaterThan(0);
  expect(await placeOf(node("Log"))).toEqual(before);
  await page.evaluate(`void addEventListener("copy", () => (window.hasCopied = true))`);
  await page.press("c", "Control");
  await page.waitUntil("the text to be copied", "window.hasCopied === true");
  // The keys are about the node again when it is clicked.
  await page.click(`${node("Log")} .head strong`);
  expect(await page.evaluate("getSelection().isCollapsed")).toBe(true);
  expect(await count(node("Log"))).toBe(1);
});

test("the time is changed without that the flow starts again, and a button clears the log", async () => {
  const { page } = flows;
  await page.click(`${node("Log")} .head strong`);
  await page.choose(".details select", "None");
  await page.waitUntilGone(`${box} time`);
  await page.choose(".details select", "Date and time, UTC (ISO 8601)");
  await page.waitFor(`${box} time`, "Z");
  await page.click(`${node("Log")} .clear`);
  await page.waitFor(box, "No lines yet");
  await page.waitUntilGone(toEnd);
  await write("Afterwards");
  await page.waitFor(box, "Afterwards");
});
