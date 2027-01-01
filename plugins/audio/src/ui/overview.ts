/** What the overview draws: every instance of the audio and speech types, what they are linked to, and where each of them runs. It is only calculated here, from what F1 has. */
import type { Box, DrawingLine, DrawingRegion } from "@f1/sdk/vue";

/** An instance as F1 has it. */
export interface OverviewObject {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly values: Readonly<Record<string, unknown>>;
  readonly problems: readonly string[];
}
export interface OverviewLink {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly problem?: string | undefined;
  /** The ID of the flow that it is in. */
  readonly flow?: string | undefined;
  /** When an event or a value went through it last. */
  readonly carriedAt?: number | undefined;
}
export interface OverviewSource {
  /** The instances of the types in `drawnTypes`. */
  readonly objects: readonly OverviewObject[];
  /** Name and type of everything else that a link leads to, such as a block of a flow, by its ID. */
  readonly others: ReadonlyMap<string, { readonly name: string; readonly type: string }>;
  readonly links: readonly OverviewLink[];
}

/** A place on the page, as `useOpenView` takes it. */
export interface OpenedPlace {
  readonly title: string;
  readonly plugin: string;
  readonly path: string;
}
export interface OverviewPort {
  /** With `inputs.`, `outputs.` or `calls.` before the name, as in the address. */
  readonly id: string;
  readonly side: "input" | "output";
  readonly label: string;
}
/** What a port is linked to that is no audio object, such as a block of a flow. It is a line of text in the box, since a box of its own would take as much room as an audio object. */
export interface OverviewRow {
  /** That of the link. */
  readonly id: string;
  /** With `inputs.`, `outputs.` or `calls.` before the name. */
  readonly port: string;
  /** Such as "Play: Notifications, in the flow Alarms". */
  readonly text: string;
  /** The address at the other end. */
  readonly title: string;
  /** The link in its flow, or the object at the other end. */
  readonly opens: OpenedPlace;
  /** When something went through it last. */
  readonly carriedAt?: number;
  /** Whether audio goes through it now. */
  readonly isActive: boolean;
  readonly problem?: string;
}
export interface OverviewNode extends Box {
  /** A browser is drawn twice, so this is not the ID of the object. */
  readonly id: string;
  /** Missing for a type without instances. */
  readonly object?: string;
  readonly title: string;
  readonly type: string;
  /** What it does right now, and whether that is something. */
  readonly state?: { readonly text: string; readonly isActive: boolean };
  /** What one should know about it, such as that nothing is linked to it. */
  readonly notes: readonly string[];
  readonly problems: readonly string[];
  readonly rows: readonly (OverviewRow & { /** The middle of it. */ readonly y: number })[];
  /** Those that a line ends at. */
  readonly ports: readonly (OverviewPort & { readonly x: number; readonly y: number })[];
  /** Where a click leads. With several, the user chooses. */
  readonly opens: readonly OpenedPlace[];
}
export interface Overview {
  readonly nodes: readonly OverviewNode[];
  readonly lines: readonly DrawingLine[];
  readonly regions: readonly DrawingRegion[];
}

const [browser, router, player, group] = ["audio.browser@1", "audio.global-push-to-talk@1", "audio.player@1", "audio.speaker-group@1"] as const;
// The overview is the one place where this plugin knows the types of another, by their names. Without the plugin Speech, there are none.
const [hears, speaks, snippet, model] = ["speech.speech-to-text@1", "speech.text-to-speech@1", "speech.snippet@1", "speech.model@1"] as const;
export const drawnTypes = [browser, router, player, group, hears, speaks, snippet, model] as const;

/** What a type has in the overview: the output that says that it is active and what that is called, the port without which nobody hears it, and where it is made. */
interface Drawn {
  readonly active?: readonly [output: string, text: string];
  readonly needs?: string;
  readonly none?: string;
  readonly page: OpenedPlace;
}
const [players, talk, groups, flows, snippets, models, here] = [
  { title: "Players and files", plugin: "audio", path: "players" },
  { title: "Push to talk", plugin: "audio", path: "push-to-talk" },
  { title: "Speaker groups", plugin: "audio", path: "groups" },
  { title: "Speech, flows and agents", plugin: "speech", path: "flows" },
  { title: "Speech, snippets", plugin: "speech", path: "snippets" },
  { title: "Speech, models", plugin: "speech", path: "models" },
  { title: "This browser", plugin: "audio", path: "browser" },
] as const;
const drawn: Readonly<Record<string, Drawn>> = {
  [browser]: { page: here },
  [router]: { active: ["isActive", "Talking"], needs: "outputs.microphone", none: "No global push to talk. Create one under Push to talk", page: talk },
  [player]: { active: ["isPlaying", "Playing"], needs: "outputs.audio", none: "No player. Create one under Players and files", page: players },
  [group]: { active: ["isPlaying", "Playing"], page: groups },
  [hears]: { active: ["isListening", "Listening"], needs: "inputs.audio", none: "No speech to text. Create one on the page Speech", page: flows },
  [speaks]: { active: ["isSpeaking", "Speaking"], needs: "outputs.audio", none: "No text to speech. Create one on the page Speech", page: flows },
  [snippet]: { active: ["isSpeaking", "Speaking"], needs: "outputs.audio", none: "No snippet. Create one on the page Speech", page: snippets },
  [model]: { page: models },
};
const modelStates: Readonly<Record<string, string>> = { "not-installed": "Not installed", installing: "Installing", installed: "Not loaded", loading: "Loading", ready: "Loaded", elsewhere: "On another computer" };

const streamPorts = new Set(["microphone", "audio", "reply", "announcement", "alarm"]);
/** Events that are linked to inputs too, and not only to calls. */
const events = new Set(["heard", "finished", "clicked"]);
const labels: Readonly<Record<string, string>> = { alarmArrived: "Alarm arrived", warningArrived: "Warning arrived", informationArrived: "Information arrived", messageArrived: "Message arrived" };
const labelOf = (port: string) => labels[port] ?? port.replace(/([a-z])([A-Z])/g, (_, before: string, after: string) => `${before} ${after.toLowerCase()}`).replace(/^./, (first) => first.toUpperCase());

/** In pixels of the drawing. */
const width = 260;
const between = 100;
const space = 24;
const title = 40;
const [headLength, rowLength, below] = [50, 22, 8];
const beside = 16;

const split = (address: string) => ({ id: address.slice(0, address.indexOf(":")), port: address.slice(address.indexOf(":") + 1) });
const isBrowser = (type: string | undefined) => type === browser;

/** Before the places are known. */
type Unplaced = Omit<OverviewNode, keyof Box | "ports" | "rows"> & { readonly ports: readonly OverviewPort[]; readonly rows: readonly OverviewRow[] };

export function overviewOf({ objects, others, links }: OverviewSource): Overview {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const typeOf = (id: string) => byId.get(id)?.type;
  // Only what has to do with audio: at least one end is an instance that is drawn.
  const shown = links.filter(({ from, to }) => [from, to].some((end) => byId.has(split(end).id)));
  /** A browser is at the left with what comes from it, and at the right with what goes to it. */
  const nodeAt = (address: string, side: "from" | "to") => {
    const { id, port } = split(address);
    return { node: isBrowser(typeOf(id)) ? `${side === "from" ? "source" : "destination"}:${id}` : id, port };
  };

  const isBetweenBoxes = ({ from, to }: OverviewLink) => [from, to].every((end) => byId.has(split(end).id));
  const lines: DrawingLine[] = shown.filter(isBetweenBoxes).map((link) => {
    const [from, to] = [nodeAt(link.from, "from"), nodeAt(link.to, "to")];
    const isStream = streamPorts.has(from.port.replace("outputs.", "")) && streamPorts.has(to.port.replace("inputs.", ""));
    const isEvent = to.port.startsWith("calls.") || events.has(nameOfPort(from.port));
    return {
      id: link.id,
      from,
      to,
      colour: `var(--f1-${isStream ? "stream" : isEvent ? "event" : "state"})`,
      style: isStream ? "thick" : isEvent ? "dashed" : "solid",
      ...(isStream && { isActive: isActive(split(link.from).id, from.port) }),
      ...(link.problem !== undefined && { problem: link.problem }),
      ...(link.carriedAt !== undefined && { carriedAt: link.carriedAt }),
    };
  });

  /** Whether audio goes out of it now. An open stream says nothing about that. */
  function isActive(id: string, port: string): boolean {
    const object = byId.get(id);
    if (!object) return false;
    const { type, values } = object;
    // What is said to a router goes to nobody else.
    if (isBrowser(type)) return values.isTalking === true && !objects.some((each) => each.type === router && each.values.isActive === true && each.values.device === id);
    const output = drawn[type]?.active?.[0];
    return port.startsWith("outputs.") && output !== undefined && values[output] === true;
  }

  // What routers and groups send on their own, outside of the links.
  const own = (id: string, from: DrawingLine["from"], to: DrawingLine["to"], isNow: boolean) => lines.push({ id, from, to, colour: "var(--f1-stream)", style: "dotted", isActive: isNow });
  for (const { id, type, values } of objects) {
    if (type === router && isBrowser(typeOf(String(values.device)))) {
      own(`${id}#microphone`, { node: `source:${values.device}`, port: "outputs.microphone" }, { node: id, port: "inputs.device" }, values.isActive === true);
      own(`${id}#reply`, { node: id, port: "outputs.reply" }, { node: `destination:${values.device}`, port: "inputs.announcement" }, values.isReplying === true);
    }
    if (type === group) for (const member of membersOf(values)) if (byId.has(member.id)) own(`${id}#${member.id}`, { node: id, port: "outputs.members" }, { node: `destination:${member.id}`, port: "inputs.group" }, values.isPlaying === true);
  }

  const flowPlace = (link: OverviewLink, flow: string): OpenedPlace => ({ title: others.get(flow)?.name ?? flow, plugin: "flow", path: `${flow.slice(flow.indexOf("/") + 1)}:selected=${link.id.slice(link.id.lastIndexOf("/") + 1)}` });
  const rows = new Map<string, OverviewRow[]>();
  for (const link of shown) {
    if (isBetweenBoxes(link)) continue;
    const isSource = byId.has(split(link.from).id);
    const [own, other] = isSource ? [link.from, link.to] : [link.to, link.from];
    const { node, port } = nodeAt(own, isSource ? "from" : "to");
    const { id } = split(other);
    const name = others.get(id)?.name ?? id;
    const place = link.flow === undefined ? undefined : flowPlace(link, link.flow);
    const row: OverviewRow = {
      id: link.id, port, title: other,
      text: `${labelOf(nameOfPort(port))}: ${name}${place ? `, in the flow ${place.title}` : ""}`,
      opens: place ?? { title: "Explorer", plugin: "explorer", path: id },
      isActive: isSource && streamPorts.has(nameOfPort(port)) && isActive(split(own).id, port),
      ...(link.carriedAt !== undefined && { carriedAt: link.carriedAt }),
      ...(link.problem !== undefined && { problem: link.problem }),
    };
    rows.set(node, [...(rows.get(node) ?? []), row]);
  }
  /** What goes in comes first, as in a flow. */
  const isOutput = ({ port }: OverviewRow) => port.startsWith("outputs.");
  const rowsOf = (node: string) => (rows.get(node) ?? []).sort((first, second) => Number(isOutput(first)) - Number(isOutput(second)) || first.text.localeCompare(second.text));

  /** Those that a line ends at. */
  function portsOf(node: string): OverviewPort[] {
    const found = new Map<string, OverviewPort>();
    for (const { from, to } of lines) {
      if (from.node === node) found.set(from.port, { id: from.port, side: "output", label: from.port === "outputs.members" ? "To members" : from.port === "outputs.reply" ? "Reply" : labelOf(nameOfPort(from.port)) });
      if (to.node === node) found.set(to.port, { id: to.port, side: "input", label: to.port === "inputs.group" ? "From groups" : to.port === "inputs.device" ? "Active browser" : labelOf(nameOfPort(to.port)) });
    }
    return [...found.values()].sort((first, second) => first.label.localeCompare(second.label));
  }
  /** The flows that it is linked in, or its own page. */
  function opensOf(id: string, page: OpenedPlace): OpenedPlace[] {
    const inFlows = new Map<string, OpenedPlace>();
    for (const link of shown) {
      if (link.flow === undefined || ![link.from, link.to].some((end) => split(end).id === id) || inFlows.has(link.flow)) continue;
      inFlows.set(link.flow, flowPlace(link, link.flow));
    }
    return inFlows.size > 0 ? [...inFlows.values()] : [page];
  }

  function nodeOf({ id, name, type, values, problems }: OverviewObject): Unplaced {
    const { active, needs, page } = drawn[type]!;
    const [ports, own] = [portsOf(id), rowsOf(id)];
    const [output, text] = active ?? [];
    const state = output !== undefined && values[output] === true ? text! : type === router && values.isReplying === true ? "Replying" : undefined;
    const offline = type === group ? membersOf(values).filter((member) => !byId.has(member.id)) : [];
    const isUnlinked = needs !== undefined ? ![...ports.map((port) => port.id), ...own.map(({ port }) => port)].includes(needs) : type === group && !ports.some(({ side }) => side === "input") && !own.some(({ port }) => port.startsWith("inputs."));
    return {
      id, object: id, title: name, type, ports, rows: own, problems,
      ...(state !== undefined && { state: { text: state, isActive: true } }),
      notes: [...(isUnlinked ? [needs === undefined ? "Nothing is linked to it" : `“${labelOf(nameOfPort(needs))}” is not linked`] : []), ...(offline.length > 0 ? [`Offline: ${offline.map((member) => member.name).join(", ")}`] : [])],
      opens: opensOf(id, page),
    };
  }
  const browserNode = (side: "source" | "destination") => ({ id, name, type, values, problems }: OverviewObject): Unplaced => ({
    id: `${side}:${id}`, object: id, title: name, type, ports: portsOf(`${side}:${id}`), rows: rowsOf(`${side}:${id}`), problems, notes: [], opens: opensOf(id, here),
    ...(side === "source" && values.isTalking === true && { state: { text: "Talking", isActive: true } }),
  });
  const ofType = (...types: string[]) => types.flatMap((type) => objects.filter((object) => object.type === type).sort((first, second) => first.name.localeCompare(second.name)));
  const nodesOf = (...types: string[]) => types.flatMap((type): Unplaced[] => {
    const found = ofType(type).map(nodeOf);
    const { none, page } = drawn[type]!;
    return found.length > 0 || none === undefined ? found : [{ id: `none:${type}`, title: none, type, ports: [], rows: [], notes: [], problems: [], opens: [page] }];
  });
  const hasSpeech = objects.some(({ type }) => type.startsWith("speech."));

  const nodes: OverviewNode[] = [];
  const regions: DrawingRegion[] = [];
  /** Puts nodes below each other in a boundary. Returns where it ends. */
  function place(id: string, text: string, list: readonly Unplaced[], x: number, y: number): number {
    let at = y + title;
    for (const node of list) {
      const placed = placedAt(node, x + space, at);
      nodes.push(placed);
      at += placed.height + beside;
    }
    const bottom = Math.max(at - beside, y + title) + space;
    regions.push({ id, title: text, x, y, width: width + 2 * space, height: bottom - y });
    return bottom;
  }

  const columnWidth = width + 2 * space;
  const start = columnWidth + between;
  const inner = title;
  const columns: { id: string; text: string; list: readonly Unplaced[] }[][] = [
    [{ id: "audio-sources", text: "Plugin audio", list: nodesOf(router, player) }],
    ...(hasSpeech ? [[{ id: "speech", text: "Plugin speech", list: nodesOf(hears, speaks, snippet) }]] : []),
    [{ id: "audio-groups", text: "Plugin audio", list: nodesOf(group) }],
  ];
  const step = columnWidth + between - 2 * space;
  let bottom = 0;
  const server = regions.push({ id: "server", title: "F1 server", x: start, y: 0, width: 0, height: 0 }) - 1;
  columns.forEach((column, index) => {
    let y = inner;
    for (const { id, text, list } of column) y = place(id, text, list, start + space + index * step, y) + beside;
    bottom = Math.max(bottom, y - beside + space);
  });
  const serverWidth = 2 * space + (columns.length - 1) * step + columnWidth;
  regions[server] = { ...regions[server]!, width: serverWidth, height: bottom };
  const sources = ofType(browser).filter(({ values }) => values.isTalking !== undefined).map(browserNode("source"));
  place("sources", "Browsers: source", sources, 0, 0);
  place("destinations", "Browsers: destination", ofType(browser).map(browserNode("destination")), start + serverWidth + between, 0);

  const used = ofType(model);
  if (used.length > 0) placeModels(used);

  /** The models are in a process of their own, below the server, in as many columns as there is room for. */
  function placeModels(list: readonly OverviewObject[]) {
    const isElsewhere = list.some(({ values }) => values.state === "elsewhere");
    const y = bottom + 2 * space;
    const perRow = Math.max(1, Math.floor((serverWidth - space) / (width + beside)));
    let at = y + title;
    for (let first = 0; first < list.length; first += perRow) {
      const row = list.slice(first, first + perRow).map((each, place) => {
        const state = String(each.values.state ?? "not-installed");
        const users = objects.filter(({ type, values }) => type !== model && type.startsWith("speech.") && values.model === each.id.slice(each.id.indexOf("/") + 1)).map(({ name }) => name).sort();
        const node: Unplaced = {
          id: each.id, object: each.id, title: each.name, type: each.type, ports: [], rows: [], problems: each.problems, opens: [models],
          state: { text: modelStates[state] ?? state, isActive: state === "ready" },
          notes: [users.length > 0 ? `Used by ${users.join(", ")}` : "Not used by any instance"],
        };
        return placedAt(node, start + space + place * (width + beside), at);
      });
      nodes.push(...row);
      at += Math.max(...row.map(({ height }) => height)) + beside;
    }
    regions.push({ id: "models", title: isElsewhere ? "Model process, on another computer" : "Model process, Python, on the computer of the F1 server", x: start, y, width: serverWidth, height: at - beside + space - y });
  }

  return { nodes, lines, regions };
}

const nameOfPort = (port: string) => port.slice(port.indexOf(".") + 1);
const membersOf = (values: OverviewObject["values"]) => (values._members ?? []) as readonly { id: string; name: string }[];

function placedAt(node: Unplaced, x: number, y: number): OverviewNode {
  const texts = (node.state ? 1 : 0) + node.notes.length + node.problems.length;
  const firstRow = headLength + texts * rowLength;
  const top = firstRow + node.rows.length * rowLength;
  const taken = { input: 0, output: 0 };
  const ports = node.ports.map((port) => ({ ...port, x: port.side === "input" ? x : x + width, y: y + top + taken[port.side]++ * rowLength + rowLength / 2 }));
  const rows = node.rows.map((row, place) => ({ ...row, y: y + firstRow + place * rowLength + rowLength / 2 }));
  return { ...node, x, y, width, height: top + Math.max(taken.input, taken.output) * rowLength + below, ports, rows };
}
