import { randomBytes } from "node:crypto";
import { modelOf, partsOfModel } from "@f1/model-providers-sdk/models";
import { refusal, type ListedModel, type Provider } from "./provider.ts";

/** The local HTTP server that has the interface of OpenAI and sends requests on. Start it with `startProxy`. */
export interface Proxy {
  /** Where it is, and a temporary key for the client. It is the same one each time that the client asks. */
  connectionFor(client: string): { readonly address: string; readonly key: string };
  stop(): Promise<void>;
}

/** In bytes. A long conversation with files is some megabytes. */
const mostBytes = 256 * 1024 * 1024;

/** Those that are used without being chosen are first, each in the order that is set. */
export const inOrderOfUse = (providers: readonly Provider[]): readonly Provider[] => [...providers.filter(({ isUsedUnchosen }) => isUsedUnchosen), ...providers.filter(({ isUsedUnchosen }) => !isUsedUnchosen)];

/** `providers` gives those that there are now, in the order that is set. */
export function startProxy(providers: () => readonly Provider[]): Proxy {
  const keys = new Map<string, string>();
  const clients = new Map<string, string>();

  const server = Bun.serve({
    port: 0,
    // Only programs on this computer.
    hostname: "127.0.0.1",
    idleTimeout: 0,
    maxRequestBodySize: mostBytes,
    async fetch(request) {
      const [, key = ""] = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "") ?? [];
      if (!clients.has(key)) return refusal(401, "The temporary key is not valid. Ask the plugin Model providers for a new connection");
      const { pathname } = new URL(request.url);
      if (request.method === "GET" && pathname === "/v1/models") return listAll();
      // Nothing else is sent on, since a program with models can have other functions that the real key opens.
      if (request.method === "POST" && pathname === "/v1/chat/completions") return chat(request);
      return refusal(404, "Only /v1/models and /v1/chat/completions can be used here");
    },
    error(error) {
      // Whoever asked has given up, and hears nothing of this.
      return refusal(500, error.message);
    },
  });

  async function listAll(): Promise<Response> {
    const all = providers();
    // One that did not answer can do so now, and nobody is to wait for the next time that it is asked by itself.
    if (all.every(({ models }) => models.length === 0)) await Promise.all(all.map((each) => each.look()));
    const data = inOrderOfUse(all).flatMap(({ key, models, isUsedUnchosen }) => models.map((model) => listed(key, model, isUsedUnchosen)));
    if (data.length > 0) return Response.json({ object: "list", data });
    return refusal(503, all.length === 0 ? "There is no model provider yet. An administrator can add one" : all.map(({ name, problem }) => problem ?? `${name} has no models`).join(". "));
  }

  async function chat(request: Request): Promise<Response> {
    let body: { model?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return refusal(400, "The request is not JSON");
    }
    if (typeof body?.model !== "string") return refusal(400, "The request says no model");
    const found = await find(body.model);
    return found ? found.provider.send("/chat/completions", JSON.stringify({ ...body, model: found.model }), request.signal) : refusal(404, `No model provider that is used without being chosen has the model ${body.model}`);
  }

  async function find(wanted: string): Promise<{ provider: Provider; model: string } | undefined> {
    const { provider: key, model } = partsOfModel(wanted);
    const chosen = providers().find((each) => each.key === key);
    if (chosen) return { provider: chosen, model };
    const usable = providers().filter(({ isOn, isUsedUnchosen }) => isOn && isUsedUnchosen);
    const search = () => usable.find(({ models }) => models.some(({ id }) => id === wanted));
    let provider = search();
    if (!provider) {
      await Promise.all(usable.map((each) => each.look()));
      provider = search();
    }
    return provider && { provider, model: wanted };
  }

  return {
    connectionFor(client) {
      let key = keys.get(client);
      if (key === undefined) {
        key = randomBytes(32).toString("hex");
        keys.set(client, key);
        clients.set(key, client);
      }
      return { address: `http://127.0.0.1:${server.port}/v1`, key };
    },
    async stop() {
      await server.stop(true);
    },
  };
}

const listed = (provider: string, { id, loaded, context_length, max_context_length, capabilities }: ListedModel, isUsedUnchosen: boolean) => ({
  id: modelOf(provider, id), object: "model", owned_by: provider, loaded: loaded ?? false, context_length: context_length ?? max_context_length, capabilities, only_when_chosen: !isUsedUnchosen,
});
