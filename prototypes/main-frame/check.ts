// PROTOTYPE. Tries the frame in a headless Edge, prints what works, and saves pictures.
import { mkdirSync } from "node:fs";
const part = process.argv[2] as "A" | "B" | "C" | "styles", copy = Number(process.argv[3] ?? 0); // Each part has a server and a browser of its own, so they can run at once.
const number = ["A", "B", "C", "styles"].indexOf(part) + 10 * copy;
const port = 4181 + number, debugPort = 9334 + number;
const tooLong = setTimeout(() => giveUp("took too long"), 40_000);
process.env.PORT = String(port);
await import("./serve.ts");
const here = import.meta.dir;
mkdirSync(`${here}/screenshots`, { recursive: true });
if (await fetch(`http://127.0.0.1:${debugPort}/json`).then(() => true, () => false)) {
  console.log(`FAILED ${part}: a browser from an earlier run still uses port ${debugPort}`);
  process.exit(1);
}
/** Edge starts itself again in another process, so stopping the one started here would leave it running. */
async function giveUp(reason: string) {
  console.log(`FAILED ${part}: ${reason}`);
  socket?.send(JSON.stringify({ id: 0, method: "Browser.close" }));
  await Bun.sleep(1500);
  process.exit(1);
}
let socket: WebSocket;
const edge = Bun.spawn(["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${here}/profile/${part}${copy}`, `--remote-debugging-port=${debugPort}`, "about:blank"], { stdout: "ignore", stderr: "ignore" });
let target: any;
for (let attempt = 0; !target && attempt < 100; attempt++) {
  await Bun.sleep(100);
  target = (await fetch(`http://127.0.0.1:${debugPort}/json`).then((reply) => reply.json(), () => []) as any[]).find(({ type }) => type === "page");
}
socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve) => (socket.onopen = resolve));
const waiting = new Map<number, (result: any) => void>();
const problems: string[] = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data as string);
  if (message.id) waiting.get(message.id)?.(message.result);
  if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description ?? "exception");
  if (message.method === "Runtime.consoleAPICalled" && ["warning", "error"].includes(message.params.type)) problems.push(message.params.args.map(({ value }: any) => value).join(" "));
};
let last = 0;
const send = (method: string, params: any = {}) => new Promise<any>((resolve) => {
  const id = ++last;
  const slow = setTimeout(() => giveUp(`no answer within 5 seconds to ${method} ${JSON.stringify(params).slice(0, 160)}`), 5000);
  waiting.set(id, (result) => { clearTimeout(slow); resolve(result); });
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression: string) => {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description}`);
  return result.value;
};
const size = (width: number, height: number) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
const scheme = (value: string) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
const open = async (address: string) => { await send("Page.navigate", { url: "about:blank" }); await send("Page.navigate", { url: `http://localhost:${port}/${address}` }); await Bun.sleep(900); };
const picture = async (name: string) => Bun.write(`${here}/screenshots/${name}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
const click = async (selector: string, text = "") => { await evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)})).click()`); await Bun.sleep(150); };
const count = (selector: string) => evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const style = (selector: string, property: string) => evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue("${property}")`);
const check = (what: string, ok: unknown, detail: unknown = "") => console.log(`${ok ? "OK    " : "FAILED"} ${what} ${detail}`);
await send("Runtime.enable");
await send("Page.enable");
await scheme("light");

for (const variant of part === "styles" ? [] : [part]) {
  await size(1280, 760);
  await open(`?variant=${variant}#/lamps`);
  check(`${variant}: four plugins have an entry, and one without a view has none`, (await count("nav a")) === 4);
  check(`${variant}: no right panel before something is selected`, (await count("aside")) === 1, await count("aside"));
  await click(".lamp .name", "Reading lamp");
  check(`${variant}: the right panel opens when the view fills it`, (await count("aside")) === 2);
  await picture(`${variant}-lamps`);
  const width = () => evaluate(`document.querySelector("aside").offsetWidth`);
  const before = await width();
  const { x, y } = await evaluate(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.querySelector(".splitter").getBoundingClientRect())`);
  const mouse = (type: string, at: number) => send("Input.dispatchMouseEvent", { type, x: at, y, button: "left", buttons: 1, clickCount: 1 });
  await mouse("mousePressed", x); await mouse("mouseMoved", x + 60); await mouse("mouseReleased", x + 60); await Bun.sleep(100);
  check(`${variant}: a panel can be resized by dragging`, (await width()) === before + 60, `${before} to ${await width()}`);
  await click("nav a", "Explorer"); await click("nav a", "Lamps");
  check(`${variant}: its size is remembered while other views are open`, (await width()) === before + 60);
  await mouse("mousePressed", x + 60); await mouse("mouseMoved", 40); await mouse("mouseReleased", 40); await Bun.sleep(100);
  check(`${variant}: dragging it to the edge collapses it`, (await count("aside")) === 0, await count("aside"));
  await click(".panel-button");
  check(`${variant}: the button brings it back with the same size`, (await width()) === before + 60, await width());
  await click(".lamp .name", "Window"); await click(".panel-button[aria-label*=right]");
  const afterCollapse = await count("aside");
  await click(".lamp .name", "Worktop");
  check(`${variant}: a collapsed right panel opens again when the view asks for it`, afterCollapse === 1 && (await count("aside")) === 2);
  if (variant === "C") {
    const navigation = () => evaluate(`document.querySelector("nav").offsetWidth`);
    const wide = await navigation();
    await click(".names");
    check("C: hiding the names makes the navigation narrower", (await navigation()) < wide && (await evaluate(`document.querySelector("nav .label").offsetWidth`)) <= 1, `${wide} to ${await navigation()}`);
    check("C: an entry without its name still tells it", (await evaluate(`document.querySelector("nav a").title`)) === "Explorer");
    await picture("C-lamps-without-names");
    await click(".names");
    check("C: the names come back", (await navigation()) === wide);
  }
  await click("nav a", "Admin");
  check(`${variant}: a view without panels has neither panels nor their buttons`, (await count("aside")) === 0 && (await count(".panel-button")) === 0);
  await picture(`${variant}-admin`);
  check(`${variant}: the badge shows who is waiting`, (await evaluate(`document.querySelector(".badge").textContent`)) === "2");
  await click("button", "Approve"); await click("button", "Approve");
  check(`${variant}: the badge disappears`, (await count(".badge")) === 0);
  await click("nav a", "Own look");
  await picture(`${variant}-own-look`);
  check(`${variant}: a view can use all the space, without scrollbars`, await evaluate(`(({ scrollWidth, clientWidth, scrollHeight, clientHeight }) => scrollWidth === clientWidth && scrollHeight === clientHeight)(document.querySelector("main .scroll"))`));
  await scheme("dark"); await click("nav a", "Explorer"); await click("td button", "Reading lamp"); await picture(`${variant}-explorer-dark`);
  await scheme("light"); await size(390, 780);
  await open(`?variant=${variant}#/lamps`); await picture(`${variant}-phone`);
  check(`${variant}: the toolbar fits on a phone`, await evaluate(`(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)(document.querySelector(".toolbar")) && document.querySelector(".toolbar").getBoundingClientRect().bottom <= document.querySelector("main .scroll").getBoundingClientRect().top`));
  await click(".lamp .name", "Reading lamp"); await picture(`${variant}-phone-right`);
  check(`${variant}: nothing is wider than a phone`, (await evaluate("document.documentElement.scrollWidth")) <= 390);
}

if (part === "styles") {
await size(1280, 760);
await open("?variant=A#/lamps");
check("Shared look: a plain button in a slot has it", (await style(".toolbar button", "border-radius")) === "6px", await style(".toolbar button", "border-radius"));
await click(".lamp .name", "Reading lamp");
check("Shared look: a scoped class of the plugin wins over a class of the shared look", (await style(".lamp.chosen", "background-color")) === "rgb(227, 235, 252)", await style(".lamp.chosen", "background-color"));
await click("nav a", "Own look");
const pink = "rgb(255, 92, 168)";
check("Own look: a simple, unscoped style of the plugin changes its own button", (await style(".toolbar .usual", "background-color")) === pink);
check("Own look: inside data-own-look, nothing of the shared look is left", (await style(".wall button", "min-height")) === "auto" || (await style(".wall button", "min-height")) === "0px", await style(".wall button", "min-height"));
check("Guard: the frame's own button is not changed by it", (await style("footer button", "background-color")) !== pink, await style("footer button", "background-color"));
await click("nav a", "Lamps");
check("Guard: the buttons of another plugin are not changed by it", (await style(".toolbar button", "background-color")) !== pink, await style(".toolbar button", "background-color"));
await open("?variant=A&unguarded#/lamps");
check("Without the guard, that careless style does reach the other plugin", (await style(".toolbar button", "background-color")) === pink);
}
check(`${part}: no errors or warnings from Vue`, problems.length === 0, problems.slice(0, 5).join("\n"));
clearTimeout(tooLong);
void send("Browser.close");
await Promise.race([edge.exited, Bun.sleep(3000)]);
process.exit(0);
