import { F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { proxyId } from "@f1/model-providers-sdk/connection";
import { modelOf, modelProviderType } from "@f1/model-providers-sdk/models";
import { proxyType } from "../types/index.ts";
import { oneAddress, readAddress, usualName } from "./addresses.ts";
import { savedProvider, startProvider, type LookTimes, type Provider } from "./provider.ts";
import { inOrderOfUse, startProxy } from "./proxy.ts";

/** What is running. */
export interface ModelProviders {
  /** Closes the proxy. The objects stay. */
  stop(): Promise<void>;
}

const proxyName = proxyId.slice(proxyId.indexOf("/") + 1);

/** Starts the plugin: the model providers from the last time, the proxy, and the object that gives connections to it. */
export async function startModelProviders(f1: Client, times: LookTimes): Promise<ModelProviders> {
  const providers = new Map<string, Provider>();
  const read = async (id: string) => (await f1.get(id).catch(() => undefined)) as LiveObject | undefined;
  const saved = await Promise.all(Object.keys(await f1.get({ owner: f1.name, type: modelProviderType })).map(read));
  const before = (await read(`${f1.name}/${proxyName}`))?.outputs;
  let order = (before?.order?.value ?? []) as readonly string[];
  let moved = (before?.moved?.value ?? []) as readonly string[];

  /** Those that are not in the order, which cannot happen unless a file was changed by hand, are last. */
  const sorted = () => [...providers.values()].sort((first, second) => placeOf(first.id) - placeOf(second.id));
  const placeOf = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const modelsNow = () => inOrderOfUse(sorted()).flatMap(({ key, models }) => models.map(({ id }) => modelOf(key, id)));

  const proxy = startProxy(sorted);
  const object = f1.announce(proxyName, {
    type: [proxyType],
    name: "Model proxy",
    persist: true,
    outputs: { run: { value: crypto.randomUUID() }, models: { value: [] }, order: { value: [...order] }, moved: { value: [...moved] } },
    onCall: {
      create: async ({ name, address }) => (await add(nameFrom(name, "A model provider"), readAddress(address))).id,
      setOrder({ order: wanted }) {
        if (wanted.length !== providers.size || new Set(wanted).size !== wanted.length || !wanted.every((id) => providers.has(id))) throw new F1Error("invalid", "The order must have each model provider once");
        order = wanted;
        show();
      },
      look: async () => void (await Promise.all([...providers.values()].map((each) => each.look()))),
      connect: (_, { from }) => proxy.connectionFor(from),
      adopt: ({ address, hadKey }, { from }) => adopting.run(() => adopt(readAddress(address), hadKey, from)),
    },
  });
  /** One after the other, so that two plugins with the same address get one model provider. */
  const adopting = inTurn();

  function show() {
    object.patch({ outputs: { models: { value: modelsNow() }, order: { value: [...order] }, moved: { value: [...moved] } } });
  }

  function requireFree(name: string) {
    if ([...providers.values()].some((each) => each.name.toLowerCase() === name.toLowerCase())) throw new F1Error("conflict", `There is already a model provider called "${name}"`);
  }

  function start(key: string, name: string, isKeyMissing: boolean): Provider {
    const provider = startProvider(f1, key, {
      ...times, name, isKeyMissing, requireFree, onChange: show,
      onRemoved() {
        providers.delete(provider.id);
        order = order.filter((id) => id !== provider.id);
        show();
      },
    });
    providers.set(provider.id, provider);
    return provider;
  }

  async function add(name: string, address: string, { isUsedUnchosen = false, isKeyMissing = false } = {}): Promise<Provider> {
    requireFree(name);
    const provider = start(freeKey(name), name, isKeyMissing);
    order = [...order, provider.id];
    await provider.configure({ address, ...(isUsedUnchosen && { isUsedUnchosen }) });
    return provider;
  }

  function freeKey(name: string): string {
    const first = keyFrom(name);
    for (let number = 1; ; number++) {
      const key = number === 1 ? first : `${first}-${number}`;
      if (key !== proxyName && !providers.has(`${f1.name}/${key}`)) return key;
    }
  }

  async function adopt(address: string, hadKey: boolean, from: string) {
    if (moved.includes(from)) return;
    if (!(await isSetUp(address))) {
      const usual = usualName(address);
      const isTaken = (name: string) => [...providers.values()].some((each) => each.name === name);
      let name = usual;
      for (let number = 2; isTaken(name); number++) name = `${usual} ${number}`;
      await add(name, address, { isUsedUnchosen: true, isKeyMissing: hadKey });
    }
    moved = [...moved, from];
    show();
  }

  /** Whether a model provider has the address. */
  async function isSetUp(address: string): Promise<boolean> {
    for (const id of providers.keys()) if (oneAddress(String((await read(id))?.config?.address ?? "")) === address) return true;
    return false;
  }

  for (const each of saved) {
    if (!each) continue;
    const { key, name, isKeyMissing } = savedProvider(each);
    start(key, name, isKeyMissing);
  }
  show();

  return {
    async stop() {
      for (const provider of providers.values()) provider.stop();
      await proxy.stop();
    },
  };
}

/** What a name is in an ID, such as `lm-studio`. */
function keyFrom(name: string): string {
  const plain = name.toLowerCase().replaceAll("ø", "oe").replaceAll("æ", "ae").replaceAll("ß", "ss").normalize("NFKD").replace(/\p{Mark}/gu, "");
  return plain.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unnamed";
}

function inTurn() {
  let last: Promise<unknown> = Promise.resolve();
  return {
    run<Result>(act: () => Promise<Result>): Promise<Result> {
      const mine = last.then(act);
      last = mine.catch(() => {});
      return mine;
    },
  };
}
