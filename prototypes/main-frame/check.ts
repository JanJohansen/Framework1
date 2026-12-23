// PROTOTYPE. Tries the frame in a headless Edge, prints what works, and saves pictures.
import { mkdirSync } from "node:fs";
const part = process.argv[2] as "A" | "B" | "C" | "D" | "tools" | "styles", copy = Number(process.argv[3] ?? 0); // Each part has a server and a browser of its own, so they can run at once.
const number = ["A", "B", "C", "D", "tools", "styles"].indexOf(part) + 10 * copy;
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
  const quick = { signal: AbortSignal.timeout(1000) };
  const server = await fetch(`http://localhost:${port}/`, quick).then(({ status }) => status, String);
  const pages = await fetch(`http://127.0.0.1:${debugPort}/json`, quick).then((reply) => reply.json(), String);
  console.log("  server:", server, " pages:", JSON.stringify(pages).slice(0, 700), " events:", JSON.stringify(events.slice(-6)));
  socket?.send(JSON.stringify({ id: 0, method: "Browser.close" }));
  await Bun.sleep(1500);
  process.exit(1);
}
let socket: WebSocket;
const events: string[] = [];
const edge = Bun.spawn(["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--disable-component-extensions-with-background-pages", "--disable-background-networking", "--disable-sync", `--user-data-dir=${here}/profile/${part}${copy}`, `--remote-debugging-port=${debugPort}`, "about:blank"], { stdout: "ignore", stderr: "ignore" });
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
  if (message.method) events.push(`${Math.round(performance.now())} ${message.method} ${message.params?.frame?.url ?? ""}`);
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
const open = async (address: string) => { await send("Page.navigate", { url: "about:blank" }); await send("Page.navigate", { url: `http://localhost:${port}/${address.replace("#", `${part === "D" || part === "tools" ? "" : "&look=light dark"}#`)}` }); await Bun.sleep(900); };
const picture = async (name: string) => Bun.write(`${here}/screenshots/${name}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
const click = async (selector: string, text = "") => { await evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)})).click()`); await Bun.sleep(150); };
const count = (selector: string) => evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const style = (selector: string, property: string) => evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue("${property}")`);
const check = (what: string, ok: unknown, detail: unknown = "") => console.log(`${ok ? "OK    " : "FAILED"} ${what} ${detail}`);
await send("Runtime.enable");
await send("Page.enable");
await scheme("light");

for (const variant of part === "styles" || part === "tools" ? [] : [part]) {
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
  if ("CD".includes(variant)) {
    const navigation = () => evaluate(`document.querySelector("nav").offsetWidth`);
    const wide = await navigation();
    await click(".names");
    check(`${variant}: hiding the names makes the navigation narrower`, (await navigation()) < wide && (await evaluate(`document.querySelector("nav .label").offsetWidth`)) <= 1, `${wide} to ${await navigation()}`);
    check(`${variant}: an entry without its name still tells it`, (await evaluate(`document.querySelector("nav a").title`)) === "Explorer");
    await picture(`${variant}-lamps-without-names`);
    await click(".names");
    check(`${variant}: the names come back`, (await navigation()) === wide);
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

if (part === "tools") {
  await size(1280, 760);
  await open("?variant=D#/lamps");
  check("D: two plugins have an icon in the top bar", (await count(".tool")) === 2);
  await click(".tool button");
  check("D: the search opens, ready to type in", await evaluate(`document.activeElement.type === "search" && !!document.querySelector(".window:popover-open")`));
  await send("Input.insertText", { text: "outside" }); await Bun.sleep(150);
  await picture("D-search");
  await click(".window li button", "Outside temperature");
  check("D: what is found opens in the Explorer, and the small window closes", (await evaluate(`location.hash`)) === "#/explorer/home-assistant/sensor.outside" && (await count(".window:popover-open")) === 0 && (await evaluate(`document.querySelector("aside.right").textContent.includes("sensor.outside")`)));
  await open("?variant=D#/lamps/home-assistant/light.porch");
  check("D: a link opens a certain lamp", await evaluate(`document.querySelector("aside.right header").textContent.includes("Porch")`));
  check("D: the icons stay in every view", await evaluate(`(async () => { for (const a of document.querySelectorAll("nav a")) { a.click(); await new Promise((r) => setTimeout(r, 100)); if (document.querySelectorAll(".tool").length !== 2) return false; } return true; })()`));
  await click("nav a", "Admin");
  check("D: the last administrator cannot be disabled, nor the admin plugin", await evaluate(`document.querySelector('[aria-label="browser-19c2 is disabled"]').disabled && document.querySelector('[aria-label="Admin is disabled"]').disabled`));
  check("D: only a disabled client can be withdrawn", (await evaluate(`[...document.querySelectorAll("td button")].map((e) => e.closest("tr").cells[0].textContent).join()`)) === "old-phone");
  await click('[aria-label="Lamps is disabled"]'); await click('[aria-label="kitchen-tablet is disabled"]');
  await picture("D-disabled");
  check("D: nothing of a disabled plugin is on the page", (await evaluate(`[...document.querySelectorAll("nav a, footer, .tools button")].every((e) => !/lamp/i.test(e.textContent + e.title))`)));
  await click('[aria-label="Lamps is disabled"]');
  check("D: it is back when it is enabled", (await evaluate(`[...document.querySelectorAll("nav a")].some((e) => e.textContent.includes("Lamps"))`)) && (await count(".tool")) === 2);
  await open("?variant=D#/lamps/home-assistant/light.porch");
  const colours = await evaluate(`[".frame", "aside.left", "main", "aside.right"].map((s) => getComputedStyle(document.querySelector(s)).backgroundColor).join(" ")`);
  check("D: the frame has one dark colour, and the panels and the content a darker one", colours === "rgb(26, 29, 35) rgb(15, 17, 21) rgb(15, 17, 21) rgb(15, 17, 21)", colours);
  // How well the quietest text can be read. 4.5 is the usual limit.
  for (const look of ["dark", "light"]) {
    await open(`?variant=D&look=${look}#/lamps/home-assistant/light.porch`);
    const lowest = await evaluate(`(() => {
      const light = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const behind = (e) => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== "rgba(0, 0, 0, 0)") return c; } };
      return Math.min(...["small", "h2", ".percent", "nav a:not(.current)", "nav a.current", "footer", "aside header"].map((s) => { const e = document.querySelector(s), [a, b] = [light(getComputedStyle(e).color), light(behind(e))].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); }));
    })()`);
    check(`D: quiet text can be read, ${look}`, lowest >= 4.5, lowest.toFixed(1));
    await picture(`D-${look}`);
  }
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
await open("?variant=A&unguarded=#/lamps");
check("Without the guard, that careless style does reach the other plugin", (await style(".toolbar button", "background-color")) === pink);
}
check(`${part}: no errors or warnings from Vue`, problems.length === 0, problems.slice(0, 5).join("\n"));
clearTimeout(tooLong);
void send("Browser.close");
await Promise.race([edge.exited, Bun.sleep(3000)]);
process.exit(0);
