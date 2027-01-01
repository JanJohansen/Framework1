import { rm } from "node:fs/promises";
import { startOnOwnDesktop } from "./own-desktop.ts";

/** Where Edge is installed. `F1_TEST_BROWSER` can lead to another browser that is made from Chromium. */
const usualPlaces = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"];

/** More options for the browser, with spaces between them, such as `--no-sandbox` in a container, where its sandbox cannot be made. */
const moreOptions = (process.env.F1_TEST_BROWSER_OPTIONS ?? "").split(" ").filter(Boolean);

/** Without extensions and everything that Edge does by itself, since it disturbs the tests. */
const browserOptions = [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--disable-extensions",
  "--disable-component-extensions-with-background-pages",
  "--disable-background-networking",
  "--disable-sync",
  // The owner sits at the same computer.
  "--mute-audio",
  // The browser chooses a free port, and writes it in a file. An earlier browser is then never in the way.
  "--remote-debugging-port=0",
];

/**
 * In milliseconds. How long one command to the browser can take, and how long a test waits for something on a page. They only end a test that would never
 * finish, so they are far longer than anything needs, also on a busy computer.
 */
const commandLimit = 120_000;
/** Whoever is writing a test can make it shorter with `F1_TEST_WAIT`, since something that is not there is then noticed sooner. */
const waitLimit = Number(process.env.F1_TEST_WAIT) || 120_000;
/**
 * What a test has waited for in vain, if anything. The tests of a part build on each other, so those after it would only run into the same limit. Their waits fail at
 * once instead, and say why.
 */
let timedOut: string | undefined;
/** The same for the browser itself, which starts and ends slower than anything on a page. */
const browserLimit = 240_000;

/** The keys that a test can press, with the numbers that browsers know them by, and the character if they have one. */
const keys = {
  Tab: { code: 9 },
  Enter: { code: 13, text: "\r" },
  Escape: { code: 27 },
  Space: { code: 32, text: " " },
  ArrowLeft: { code: 37 },
  ArrowRight: { code: 39 },
  ArrowDown: { code: 40 },
  Delete: { code: 46 },
  F11: { code: 122 },
  a: { code: 65 },
  c: { code: 67 },
  v: { code: 86 },
  y: { code: 89 },
  z: { code: 90 },
} as const;
export type Key = keyof typeof keys;

/** A message from the browser. Only what is used here is described. */
interface BrowserMessage {
  id?: number;
  sessionId?: string;
  method?: string;
  params?: any;
  result?: any;
  error?: { message: string };
}

/**
 * One page in a browser, for tests of what only a browser can show. The mouse and the keyboard work as those
 * of a user, so something that is covered cannot be clicked. Every function that looks for something waits
 * until it is there, and says what is on the page if it does not come. `selector` is as in CSS, and `text` is a
 * part of the text or of the label for screen readers.
 */
export interface Page {
  goTo(address: string): Promise<void>;
  reload(): Promise<void>;
  click(selector: string, text?: string): Promise<void>;
  /** Clicks a text field, and types instead of what it had. */
  type(selector: string, text: string): Promise<void>;
  /** Holds the mouse button down on something, moves the mouse sideways, and lets go. In pixels, and negative to the left. */
  drag(selector: string, distance: number): Promise<void>;
  /** The same in three steps, for a test that looks at what the page shows in between. `holds` is a key that is held down meanwhile. */
  holdMouse(selector: string, holds?: "Shift"): Promise<void>;
  /** To the middle of something, or by a distance in pixels. */
  moveMouse(to: string | { x: number; y: number }): Promise<void>;
  letGoOfMouse(): Promise<void>;
  /** Turns the wheel over the middle of something. Negative is away from the user. */
  turnWheel(selector: string, distance: number): Promise<void>;
  /** Puts two fingers on something, and moves them until they are so many times as far from each other. */
  pinch(selector: string, factor: number): Promise<void>;
  /** Puts a finger on something, moves it so many pixels and lets go. */
  dragFinger(selector: string, by: { x: number; y: number }): Promise<void>;
  doubleClick(selector: string): Promise<void>;
  /** Chooses in a list, by a part of the text. */
  choose(selector: string, text: string): Promise<void>;
  /** Types at the cursor, a character at a time as the keyboard does. */
  insert(text: string): Promise<void>;
  /** Refuses to load what has an address that fits, with `*` for anything. */
  block(address: string): Promise<void>;
  /** Presses a key for what has the focus, alone or while another is held down. */
  press(key: Key, holds?: "Control" | "Alt"): Promise<void>;
  /** In pixels. */
  resize(width: number, height: number): Promise<void>;
  /** Pretends that the user has chosen these colours for the whole device. */
  imitateDevice(colours: "dark" | "light"): Promise<void>;
  /** Pretends that the screen is one that is touched, such as that of a tablet, where the common look makes controls larger. */
  imitateTouch(): Promise<void>;
  /** Goes to the page before, as the back button does. */
  goBack(): Promise<void>;
  /** Runs JavaScript in each page that is opened from now on, before anything of the page itself. */
  prepare(script: string): Promise<void>;
  /** Saves what the page looks like as a PNG, for a person to look at. */
  savePicture(path: string): Promise<void>;
  waitFor(selector: string, text?: string): Promise<void>;
  waitUntilGone(selector: string, text?: string): Promise<void>;
  /** Waits until JavaScript in the page gives something that counts as true. `what` is what it is waiting for. */
  waitUntil(what: string, condition: string): Promise<void>;
  /** Waits until nothing in the page glides or fades any more, and what has changed has been drawn. */
  standStill(): Promise<void>;
  /** Holds the timers of the page that are set with exactly this many milliseconds from now on. They run each time the test calls the function that it gives. */
  holdTimers(milliseconds: number): Promise<() => Promise<void>>;
  /** Why the browser does not offer to install the page as an app. Empty when it does. */
  findInstallProblems(): Promise<string[]>;
  /** All text that the page shows. */
  text(): Promise<string>;
  /** Runs JavaScript in the page, and returns the result, or that of its promise. */
  evaluate(expression: string): Promise<any>;
  /** Warnings, errors and exceptions in the console of the page. */
  readonly problems: string[];
}

/** An Edge without a window, with its own empty profile. Each page is that of a new person, who shares nothing with the others. */
export interface Browser {
  openPage(address: string): Promise<Page>;
  /** Finished when no process and no file of the browser is left. */
  close(): Promise<void>;
}

export async function startBrowser(folder: string): Promise<Browser> {
  const profile = profileIn(folder);
  const program = await findBrowser();
  const errorFile = `${folder}/browser-errors.txt`;
  startOnOwnDesktop([program, ...browserOptions, ...moreOptions, `--user-data-dir=${profile}`, "about:blank"], errorFile);
  const address = await until("the browser to start", () => addressOf(profile), browserLimit).catch(async (error: Error) => {
    const written = await Bun.file(errorFile).text().catch(() => "");
    throw new Error(`${error.message}${written && `. It wrote:\n${written.slice(0, 2000)}`}`);
  });
  const connection = await connectTo(address);

  return {
    async openPage(address) {
      const { browserContextId } = await connection.send("Target.createBrowserContext");
      const { targetId } = await connection.send("Target.createTarget", { url: "about:blank", browserContextId });
      const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
      const page = await createPage((method, params) => connection.send(method, params, sessionId), (listener) => connection.listen(sessionId, listener));
      await page.goTo(address);
      return page;
    },
    close: () => closeBrowserIn(folder),
  };
}

/** Works from any process, also after the one that started the browser has been stopped. */
export async function closeBrowserIn(folder: string): Promise<void> {
  const profile = profileIn(folder);
  const address = await addressOf(profile);
  // Edge starts itself again in another process, so stopping the one that was started would leave it running.
  if (address !== undefined) {
    await connectTo(address).then(
      ({ send }) => send("Browser.close"),
      () => {},
    );
  }
  // Windows refuses this for as long as the browser runs.
  await until("the browser to end", () => rm(profile, { recursive: true, force: true }).then(() => true, () => undefined), browserLimit);
}

function profileIn(folder: string): string {
  return `${folder}/browser-profile`;
}

async function findBrowser(): Promise<string> {
  const places = process.env.F1_TEST_BROWSER ? [process.env.F1_TEST_BROWSER] : usualPlaces;
  for (const place of places) if (await Bun.file(place).exists()) return place;
  throw new Error(`There is no browser at ${places.join(" or ")}. Set F1_TEST_BROWSER to the path of one`);
}

async function addressOf(profile: string): Promise<string | undefined> {
  const [port, path] = (await Bun.file(`${profile}/DevToolsActivePort`).text().catch(() => "")).split("\n");
  return port && path ? `ws://127.0.0.1:${port}${path}` : undefined;
}

async function until<Result>(what: string, find: () => Promise<Result | undefined>, limit = waitLimit): Promise<Result> {
  const deadline = Date.now() + limit;
  while (Date.now() < deadline) {
    const found = await find();
    if (found !== undefined) return found;
    await Bun.sleep(25);
  }
  throw new WaitLimit(`Waited ${limit / 1000} seconds for ${what}`);
}

/** Nothing came within the limit. */
class WaitLimit extends Error {}

interface BrowserConnection {
  /** Without a session, the command is for the browser itself. */
  send(method: string, params?: object, sessionId?: string): Promise<any>;
  listen(sessionId: string, listener: (message: BrowserMessage) => void): void;
}

async function connectTo(address: string): Promise<BrowserConnection> {
  const socket = new WebSocket(address);
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  socket.onopen = () => resolve();
  socket.onerror = () => reject(new Error(`Could not connect to the browser at ${address}`));
  await promise;
  const waiting = new Map<number, (message: BrowserMessage) => void>();
  const listeners = new Map<string, (message: BrowserMessage) => void>();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as BrowserMessage;
    if (message.id !== undefined) waiting.get(message.id)?.(message);
    else if (message.sessionId) listeners.get(message.sessionId)?.(message);
  };

  return {
    send(method, params = {}, sessionId) {
      const id = ++last;
      return new Promise((resolve, reject) => {
        const what = `${method} ${JSON.stringify(params).slice(0, 200)}`;
        const tooSlow = setTimeout(() => reject(new Error(`The browser did not answer within ${commandLimit / 1000} seconds to ${what}`)), commandLimit);
        waiting.set(id, ({ result, error }) => {
          clearTimeout(tooSlow);
          waiting.delete(id);
          if (error) reject(new Error(`${what}: ${error.message}`));
          else resolve(result);
        });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    },
    listen: (sessionId, listener) => void listeners.set(sessionId, listener),
  };
}

type Send = (method: string, params?: object) => Promise<any>;

async function createPage(send: Send, listen: (listener: (message: BrowserMessage) => void) => void): Promise<Page> {
  const problems: string[] = [];
  let whenLoaded = () => {};
  listen(({ method, params }) => {
    if (method === "Page.loadEventFired") whenLoaded();
    if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === "Runtime.consoleAPICalled" && ["warning", "error"].includes(params.type)) {
      problems.push(params.args.map(({ value, description }: any) => value ?? description).join(" "));
    }
  });
  await send("Runtime.enable");
  await send("Page.enable");
  const resize = (width: number, height: number) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await resize(1280, 760);

  async function load(method: string, params?: object) {
    const loaded = new Promise<void>((resolve) => (whenLoaded = resolve));
    const { errorText, loaderId } = await send(method, params);
    if (errorText) throw new Error(`The page could not be opened: ${errorText}`);
    // Only what follows # has changed, so the page stays. Chromium then gives no ID for what is loaded.
    if (method === "Page.navigate" && loaderId === undefined) return false;
    await loaded;
    return true;
  }

  async function evaluate(expression: string) {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  }

  /** What finds the first element that fits, in the form of JavaScript for the page. */
  function finding(selector: string, text = "") {
    const has = `(element.textContent + " " + (element.ariaLabel ?? "")).includes(${JSON.stringify(text)})`;
    return `[...document.querySelectorAll(${JSON.stringify(selector)})].find((element) => ${has})`;
  }

  /** Asks the page again and again until the condition gives something. It must only read, since it is asked again from the start when the page is loaded again meanwhile. */
  async function untilOnPage(what: string, condition: string) {
    const ask = () =>
      evaluate(condition).catch((error: Error) => {
        // The page that was asked is gone, and the one that comes instead can answer.
        if (!error.message.endsWith("Inspected target navigated or closed")) throw error;
      });
    if (timedOut !== undefined) throw new Error(`Not waited for ${what}, since an earlier wait in this part has run into its limit: ${timedOut}`);
    try {
      return await until(what, async () => (await ask()) || undefined);
    } catch (error) {
      if (error instanceof WaitLimit) timedOut = what;
      const seen = await evaluate("document.body.innerText").catch(String);
      throw new Error(`${(error as Error).message}. The page shows:\n${seen}\n${problems.join("\n")}`);
    }
  }

  const described = (selector: string, text?: string) => (text === undefined ? selector : `${selector} with "${text}"`);

  /**
   * The middle of something that can be clicked and stands still. While the page is still being laid out, such as after a new size, the
   * mouse would be pressed on one thing and released on another, and that is no click.
   */
  function pointOn(selector: string, text?: string): Promise<{ x: number; y: number }> {
    // Found again after it has been scrolled to. What is in front of it would get the click of a user.
    return untilOnPage(
      `${described(selector, text)} to be clicked`,
      `(async () => {
        const find = () => {
          const found = ${finding(selector, text)};
          found?.scrollIntoView({ block: "nearest" });
          // The first line of a link that is broken into several, since the middle of them all can be empty.
          const { x, y, width, height } = [...(found?.getClientRects() ?? [])].find(({ width, height }) => width > 0 && height > 0) ?? found?.getBoundingClientRect() ?? {};
          const point = { x: x + width / 2, y: y + height / 2 };
          const atPoint = found && document.elementFromPoint(point.x, point.y);
          return atPoint && (found.contains(atPoint) || atPoint.contains(found)) && !found.disabled ? point : undefined;
        };
        const first = find();
        // What a new size changes is drawn in the first frame, and what the page then does about it in the second.
        for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
        const second = find();
        return first && second && first.x === second.x && first.y === second.y ? second : undefined;
      })()`,
    );
  }

  /** How often a click is tried on something that moves. */
  const mostTries = 20;
  /**
   * Clicks on what fits. It can move between finding it and the click, such as when a list above it grows, and something else would then be
   * clicked. The page therefore checks what the mouse is pressed on, and lets nothing notice a click on something else, which is tried again.
   * When it moves before the mouse is released, the browser gives it no click, and that is tried again too.
   */
  async function clickOn(selector: string, text?: string, clickCount = 1) {
    for (let tries = 0; tries < mostTries; tries++) {
      const mouse = { ...(await pointOn(selector, text)), button: "left", clickCount };
      await evaluate(`(() => {
        const types = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"];
        let found, pressed;
        let [hasMissed, hasMoved] = [false, false];
        const check = (event) => {
          if (event.type === "pointerdown") {
            found = ${finding(selector, text)};
            pressed = event.target;
            // What is around it gets the click when it has just moved away. That is a hit only within its edges, such as for something that lets the mouse through.
            const edges = found?.getBoundingClientRect();
            const isWithin = edges && event.clientX >= edges.left && event.clientX <= edges.right && event.clientY >= edges.top && event.clientY <= edges.bottom;
            hasMissed = !found || !(found.contains(pressed) || (pressed.contains(found) && isWithin));
          }
          // What is gone has been clicked, such as a menu that closes when the mouse is pressed.
          // The event itself can go to something else, which has asked for all that the mouse does while its button is held.
          if (event.type === "mouseup" && !hasMissed) {
            const released = document.elementFromPoint(event.clientX, event.clientY);
            hasMoved = found?.isConnected === true && released !== pressed && !found.contains(released);
          }
          if (!hasMissed && !(hasMoved && event.type === "click")) return;
          event.preventDefault();
          event.stopImmediatePropagation();
        };
        for (const type of types) window.addEventListener(type, check, true);
        window.endClick = () => {
          for (const type of types) window.removeEventListener(type, check, true);
          delete window.endClick;
          return hasMissed || hasMoved;
        };
      })()`);
      await send("Input.dispatchMouseEvent", { ...mouse, type: "mousePressed" });
      await send("Input.dispatchMouseEvent", { ...mouse, type: "mouseReleased" });
      // A click that opens another page has hit, and the check is gone with the page before.
      if (!(await evaluate("window.endClick?.() ?? false").catch(() => false))) return;
    }
    throw new Error(`${described(selector, text)} moved away from the mouse ${mostTries} times`);
  }

  /** What glides for ever, such as a sign that something is being loaded, is not waited for. */
  const standStill = () =>
    untilOnPage(
      "the page to stand still",
      `(async () => {
        const gliding = () => document.getAnimations().filter((each) => each.playState === "running" && Number.isFinite(each.effect?.getComputedTiming().endTime));
        await Promise.all(gliding().map((each) => each.finished.catch(() => {})));
        const place = () => [...document.querySelectorAll("body *")].map((each) => { const { x, y, width, height } = each.getBoundingClientRect(); return [x, y, width, height]; }).join();
        const before = place();
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
        return gliding().length === 0 && place() === before;
      })()`,
    );

  async function holdTimers(milliseconds: number) {
    await evaluate(`(() => {
      const { setTimeout, clearTimeout } = window;
      const held = ((window.heldTimers ??= {})[${milliseconds}] = new Map());
      let last = 0;
      window.setTimeout = (run, pause, ...given) => {
        if (pause !== ${milliseconds}) return setTimeout(run, pause, ...given);
        const timer = "held ${milliseconds} " + ++last;
        held.set(timer, () => run(...given));
        return timer;
      };
      window.clearTimeout = (timer) => held.delete(timer) || clearTimeout(timer);
    })()`);
    return () => evaluate(`(() => { const held = window.heldTimers[${milliseconds}]; const runs = [...held.values()]; held.clear(); for (const run of runs) run(); })()`) as Promise<void>;
  }

  /** Where the mouse is while its button is held down. */
  let mouse = { x: 0, y: 0, modifiers: 0 };

  return {
    problems,
    standStill,
    holdTimers,
    async goTo(address) {
      if (await load("Page.navigate", { url: address })) return;
      // The browser answers before the page has the new address, and what comes next could overtake it.
      await untilOnPage(`the address ${address}`, `location.href === new URL(${JSON.stringify(address)}, location.href).href`);
    },
    reload: async () => void (await load("Page.reload")),
    click: (selector, text) => clickOn(selector, text),
    async choose(selector, text) {
      // The list can be there before all that is in it, and nothing would then be chosen.
      const isInList = `[...(${finding(selector)}?.options ?? [])].some((option) => option.text.includes(${JSON.stringify(text)}))`;
      await untilOnPage(described(selector, text), isInList);
      // The browser draws the open list outside the page, where the mouse of a test cannot reach it.
      await evaluate(`(() => {
        const list = ${finding(selector)};
        list.selectedIndex = [...list.options].findIndex((option) => option.text.includes(${JSON.stringify(text)}));
        list.dispatchEvent(new Event("change", { bubbles: true }));
      })()`);
    },
    async doubleClick(selector) {
      await clickOn(selector);
      await clickOn(selector, undefined, 2);
    },
    async drag(selector, distance) {
      const { x, y } = await pointOn(selector);
      await send("Input.dispatchMouseEvent", { x, y, button: "left", clickCount: 1, type: "mousePressed" });
      for (const part of [0.25, 0.5, 0.75, 1]) await send("Input.dispatchMouseEvent", { x: x + distance * part, y, button: "left", buttons: 1, type: "mouseMoved" });
      await send("Input.dispatchMouseEvent", { x: x + distance, y, button: "left", clickCount: 1, type: "mouseReleased" });
    },
    async holdMouse(selector, holds) {
      mouse = { ...(await pointOn(selector)), modifiers: holds === "Shift" ? 8 : 0 };
      await send("Input.dispatchMouseEvent", { ...mouse, button: "left", clickCount: 1, type: "mousePressed" });
    },
    async moveMouse(to) {
      const from = mouse;
      const end = typeof to === "string" ? await pointOn(to) : { x: from.x + to.x, y: from.y + to.y };
      for (const part of [0.25, 0.5, 0.75, 1]) {
        mouse = { ...from, x: from.x + (end.x - from.x) * part, y: from.y + (end.y - from.y) * part };
        await send("Input.dispatchMouseEvent", { ...mouse, button: "left", buttons: 1, type: "mouseMoved" });
      }
    },
    letGoOfMouse: async () => void (await send("Input.dispatchMouseEvent", { ...mouse, button: "left", clickCount: 1, type: "mouseReleased" })),
    turnWheel: async (selector, distance) => void (await send("Input.dispatchMouseEvent", { ...(await pointOn(selector)), type: "mouseWheel", deltaX: 0, deltaY: distance })),
    async pinch(selector, factor) {
      const { x, y } = await pointOn(selector);
      const fingers = (distance: number) => [{ x: x - distance, y, id: 1 }, { x: x + distance, y, id: 2 }];
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(40) });
      for (const part of [0.25, 0.5, 0.75, 1]) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(40 * (1 + (factor - 1) * part)) });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    async dragFinger(selector, by) {
      const { x, y } = await pointOn(selector);
      const finger = (part: number) => [{ x: x + by.x * part, y: y + by.y * part, id: 1 }];
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: finger(0) });
      for (const part of [0.25, 0.5, 0.75, 1]) await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: finger(part) });
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    async type(selector, text) {
      await clickOn(selector);
      // A page that has just been opened can get a text above the field between finding it and the click, and the field has then moved.
      if (!(await evaluate(`${finding(selector)}?.contains(document.activeElement)`))) await clickOn(selector);
      await evaluate("document.activeElement.select()");
      await send("Input.insertText", { text });
    },
    async insert(text) {
      for (const character of text) await send("Input.dispatchKeyEvent", { type: "char", text: character });
    },
    async block(address) {
      await send("Network.enable");
      await send("Network.setBlockedURLs", { urls: [address] });
    },
    async press(key, holds) {
      const { code, ...text } = keys[key];
      const pressed = { key: key === "Space" ? " " : key, code: key, windowsVirtualKeyCode: code, modifiers: { Control: 2, Alt: 1, none: 0 }[holds ?? "none"] };
      await send("Input.dispatchKeyEvent", { ...pressed, ...text, type: "keyDown" });
      await send("Input.dispatchKeyEvent", { ...pressed, type: "keyUp" });
    },
    resize,
    imitateTouch: () => send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }),
    imitateDevice: (colours) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: colours }] }),
    goBack: () => evaluate("history.back()"),
    prepare: async (source) => void (await send("Page.addScriptToEvaluateOnNewDocument", { source })),
    savePicture: async (path) => void (await Bun.write(path, Buffer.from((await send("Page.captureScreenshot")).data, "base64"))),
    waitFor: async (selector, text) => void (await untilOnPage(described(selector, text), `!!${finding(selector, text)}`)),
    waitUntilGone: async (selector, text) => void (await untilOnPage(`${described(selector, text)} to be gone`, `!${finding(selector, text)}`)),
    waitUntil: async (what, condition) => void (await untilOnPage(what, condition)),
    async findInstallProblems() {
      const { errors } = await send("Page.getAppManifest");
      const { installabilityErrors } = await send("Page.getInstallabilityErrors");
      const ids = installabilityErrors.map(({ errorId }: { errorId: string }) => errorId);
      // Each page of a test is as in a private window, where nothing can be installed.
      return [...errors.map(({ message }: { message: string }) => message), ...ids.filter((id: string) => id !== "in-incognito")];
    },
    text: () => evaluate("document.body.innerText"),
    evaluate,
  };
}
