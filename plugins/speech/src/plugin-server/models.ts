import { F1Error, type Client, type OwnedObject } from "@f1/sdk";
import { catalog, describedModel, type ModelId } from "../types/catalog.ts";
import { partsOf } from "../types/text-parts.ts";
import { speechModel, type ModelState, type RealModelState } from "../types/index.ts";
import type { Engine, VoiceRecording } from "./engine.ts";
import { isCompiledFirst, type Runtime } from "./environments.ts";
import { createPythonServer, type Answer, type PythonRequest, type PythonServer } from "./python-server.ts";
import { readAhead } from "./read-ahead.ts";
import type { Sound } from "./sound.ts";

/**
 * The models on this computer, each with an object that says how it is. A model is loaded when it is first used, and unloaded when nobody has used it for a
 * while, since other programs need the memory too. Get them from `startModels`.
 */
export interface Models extends Omit<Engine, "speak"> {
  speak(...given: Parameters<Engine["speak"]>): AsyncGenerator<Sound>;
  clean(sound: Sound): Promise<Sound>;
  /** Makes a file of a sound, in the program that has this model. */
  encode(model: string, sound: Sound, format: "mp3" | "flac"): Promise<Uint8Array<ArrayBuffer>>;
  /** Reads a sound from a file, such as MP3 or FLAC, in the program that has this model. Fails when it is not a file with sound. */
  decode(model: string, file: Uint8Array): Promise<Sound>;
  /** The state here, also when the model of another computer is used instead. */
  stateOf(model: string): RealModelState;
  /** Whether it can be used here, although it may have to be loaded first. */
  canUse(model: string): boolean;
  /** Tells that some models are on another computer, which this one uses. */
  showElsewhere(models: ReadonlySet<string>): void;
  /** After how many milliseconds a model that nobody uses is unloaded. */
  unloadAfter(time: number): void;
  /** Called each time the state of a model has changed. */
  onChange(listener: () => void): void;
  stop(): Promise<void>;
}

interface Model {
  readonly id: ModelId;
  object: OwnedObject<readonly [typeof speechModel]>;
  state: RealModelState;
  /** How many use it right now. */
  users: number;
  timer?: ReturnType<typeof setTimeout>;
  loading?: Promise<void>;
}

export async function startModels(f1: Client, runtime: Runtime, usualTime: number): Promise<Models> {
  const models = new Map<string, Model>();
  const servers = new Map<string, PythonServer>();
  const listeners: (() => void)[] = [];
  let unloadTime = usualTime;
  /** They go one after the other, since several models share their packages. */
  let lastInstallation = Promise.resolve();
  let elsewhere: ReadonlySet<string> = new Set();

  function serverOf(environment: string): PythonServer {
    const existing = servers.get(environment);
    if (existing) return existing;
    const server = createPythonServer({
      ...runtime.serverOf(environment),
      onEnded() {
        for (const model of models.values()) if (runtime.environmentOf(model.id) === environment && ["loading", "ready"].includes(model.state)) change(model, "installed");
      },
    });
    servers.set(environment, server);
    return server;
  }

  const shownState = ({ id, state }: Model): ModelState => (elsewhere.has(id) ? "elsewhere" : state);

  function change(model: Model, state: Model["state"], problem?: string) {
    model.state = state;
    model.object.patch({ outputs: { state: { value: shownState(model) }, progress: null, error: { value: problem === undefined ? [] : [problem] } } });
    for (const listener of listeners) listener();
  }

  async function askOnce(model: Model, request: PythonRequest, data?: Uint8Array): Promise<Answer | undefined> {
    let answer: Answer | undefined;
    for await (const each of serverOf(runtime.environmentOf(model.id)).ask({ ...request, model: model.id }, data)) answer = each;
    return answer;
  }

  /** Puts it in the memory, unless it is there. Several can wait for the same. */
  function load(model: Model): Promise<void> {
    if (model.state === "ready") return Promise.resolve();
    model.loading ??= (async () => {
      change(model, "loading");
      try {
        await askOnce(model, { do: "load" });
        change(model, "ready");
      } catch (error) {
        change(model, "installed", messageOf(error));
        throw error;
      } finally {
        model.loading = undefined;
      }
    })();
    return model.loading;
  }

  async function unload(model: Model) {
    clearTimeout(model.timer);
    if (model.state !== "ready") return;
    const environment = runtime.environmentOf(model.id);
    const others = [...models.values()].some((other) => other !== model && runtime.environmentOf(other.id) === environment && ["loading", "ready"].includes(other.state));
    change(model, "installed");
    // Only a program that ends gives everything back.
    if (others) await askOnce(model, { do: "unload" });
    else await servers.get(environment)?.end();
  }

  function required(id: string, task?: string): Model {
    const model = models.get(id);
    const described = describedModel(id);
    if (!model || !described || (task !== undefined && described.task !== task)) throw new F1Error("not-found", `There is no model "${id}"`);
    if (model.state === "not-installed" || model.state === "installing") throw new F1Error("not-found", missingModelText(id));
    return model;
  }

  /** Takes a model that is loaded into use. What it returns lets go of it again. */
  async function take(id: string, task?: string): Promise<{ model: Model; letGo: () => void }> {
    const model = required(id, task);
    model.users++;
    clearTimeout(model.timer);
    const letGo = () => {
      model.users--;
      if (model.users === 0) model.timer = setTimeout(() => void unload(model).catch(console.error), unloadTime);
    };
    try {
      await load(model);
    } catch (error) {
      letGo();
      throw error;
    }
    return { model, letGo };
  }

  /** Loads it, and lets it be unloaded again when nobody has used it for a while. */
  async function preload(id: string) {
    (await take(id)).letGo();
  }

  async function install(model: Model) {
    change(model, "installing");
    model.object.patch({ outputs: { progress: { value: "Waiting for another installation" } } });
    const before = lastInstallation;
    const { promise, resolve } = Promise.withResolvers<void>();
    lastInstallation = promise;
    await before;
    try {
      await runtime.install(model.id, (progress) => model.object.patch({ outputs: { progress: { value: progress } } }));
      if (isCompiledFirst(model.id)) {
        model.object.patch({ outputs: { progress: { value: "Compiling, which takes some minutes the first time" } } });
        await askOnce(model, { do: "load" });
        await serverOf(runtime.environmentOf(model.id)).end();
      }
      change(model, "installed");
    } catch (error) {
      await runtime.uninstall(model.id).catch(console.error);
      change(model, "not-installed", `It could not be installed: ${messageOf(error)}`);
    } finally {
      resolve();
    }
  }

  for (const { id, title, description } of catalog) {
    const state = (await runtime.isInstalled(id)) ? "installed" : "not-installed";
    const model = { id, state, users: 0 } as unknown as Model;
    model.object = f1.announce(id, {
      type: [speechModel],
      name: title,
      description,
      outputs: { state: { value: state } },
      onCall: {
        // It takes minutes, so the caller is told only that it has begun. The object says how it goes.
        install() {
          if (model.state !== "not-installed") throw new F1Error("conflict", "It is installed already, or is being installed");
          void install(model);
        },
        async uninstall() {
          if (model.state === "installing" || model.users > 0) throw new F1Error("conflict", "It is in use right now");
          await unload(model);
          await runtime.uninstall(id);
          change(model, "not-installed");
        },
        load: () => preload(id),
        async unload() {
          if (model.users > 0) throw new F1Error("conflict", "It is in use right now");
          await unload(model);
        },
      },
    });
    models.set(id, model);
  }

  return {
    async *speak({ text, model: id, style, language }, signal, voice?: VoiceRecording) {
      const { title, onlyLanguages, takesStyle, givesAllAtOnce, hasOwnVoice } = describedModel(id) ?? {};
      if (language !== undefined && onlyLanguages && !onlyLanguages.includes(language)) throw new F1Error("invalid", `${title} speaks only English`);
      const { model, letGo } = await take(id, "speak");
      try {
        const request = { do: "speak", model: id, ...(style && takesStyle && { style }), ...(language && { language }), ...voice };
        const parts = givesAllAtOnce && (voice || hasOwnVoice) ? partsOf(text) : [text];
        const server = serverOf(runtime.environmentOf(model.id));
        async function* sayAll(stopped: AbortSignal) {
          for (const part of parts) {
            for await (const { data, sampleRate } of server.ask({ ...request, text: part }, undefined, stopped)) if (data.length > 0) yield { data, sampleRate: sampleRate as number };
          }
        }
        // The next part is made while the one before it is heard, although whoever sends the sound takes it no faster than that.
        yield* readAhead(sayAll, signal);
      } finally {
        letGo();
      }
    },

    async hear(id, { data, sampleRate }) {
      const { model, letGo } = await take(id, "hear");
      try {
        return ((await askOnce(model, { do: "hear", sampleRate }, data))?.text as string | undefined) ?? "";
      } finally {
        letGo();
      }
    },

    async clean({ data, sampleRate }) {
      const { model, letGo } = await take("dpdfnet", "clean");
      try {
        const cleaned = (await askOnce(model, { do: "clean", sampleRate }, data))!;
        return { data: cleaned.data, sampleRate: cleaned.sampleRate as number };
      } finally {
        letGo();
      }
    },

    async encode(id, { data, sampleRate }, format) {
      const { model, letGo } = await take(id);
      try {
        return new Uint8Array((await askOnce(model, { do: "encode", sampleRate, format }, data))!.data);
      } finally {
        letGo();
      }
    },

    async decode(id, file) {
      const { model, letGo } = await take(id);
      try {
        const decoded = (await askOnce(model, { do: "decode" }, file))!;
        return { data: decoded.data, sampleRate: decoded.sampleRate as number };
      } finally {
        letGo();
      }
    },

    stateOf: (id) => models.get(id)?.state ?? "not-installed",
    load: preload,
    canUse: (id) => ["installed", "loading", "ready"].includes(models.get(id)?.state ?? "not-installed"),
    showElsewhere(ids) {
      elsewhere = ids;
      for (const model of models.values()) model.object.patch({ outputs: { state: { value: shownState(model) } } });
    },
    unloadAfter: (time) => void (unloadTime = time),
    onChange: (listener) => void listeners.push(listener),
    async stop() {
      for (const { timer } of models.values()) clearTimeout(timer);
      await Promise.all([...servers.values()].map((server) => server.end()));
    },
  };
}

/** What whoever wants to use a model is told when it is nowhere. */
export const missingModelText = (model: string) => `${describedModel(model)?.title ?? model} is not installed. An administrator installs it on the page Speech`;
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
