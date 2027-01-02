/** How each model is installed and run. Its versions are fixed here, so that every home gets what has been tried. */
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { replacedModels, type ModelId } from "../types/catalog.ts";

interface Environment {
  /** The file with the models in the folder `python`. */
  readonly file: string;
  readonly packages: readonly string[];
  /** Where the packages for the graphics card are, besides the usual place. */
  readonly index?: string;
  readonly variables?: Record<string, string>;
}

const cuda = "https://download.pytorch.org/whl/cu128";
const python = "3.12";

/** Each is a set of Python packages with a program of its own, since the models need different versions of PyTorch. */
const environments = {
  processor: { file: "on_processor.py", packages: ["sherpa-onnx==2.0.4", "soundfile==0.14.0", "numpy==2.5.5", "certifi==2026.11.20"] },
  voxcpm: {
    file: "with_voxcpm.py",
    // Without the version of Triton that belongs to that of PyTorch, VoxCPM2 is not compiled, and is then slower than speech.
    packages: ["torch==2.11.0+cu128", "torchaudio==2.11.0+cu128", "voxcpm==2.0.3", "transformers==5.27.1", ...(process.platform === "win32" ? ["triton-windows==3.6.0.post26"] : [])],
    index: cuda,
    // The package fills 9 GB with weights that it replaces while it loads. Without this, mimalloc, which PyTorch uses on Windows, keeps that memory for as long as the program runs.
    variables: { MIMALLOC_PURGE_DELAY: "0" },
  },
  // Named after the first model that it had. Edda uses the same packages.
  omnivoice: {
    file: "with_transformers.py",
    packages: ["torch==2.8.0+cu128", "torchaudio==2.8.0+cu128", "omnivoice==0.2.1", "transformers==5.27.1"],
    index: cuda,
    // It otherwise downloads code that needs Triton, and does not start without it.
    variables: { USE_HUB_KERNELS: "NO" },
  },
} as const satisfies Record<string, Environment>;

export type EnvironmentName = keyof typeof environments;

/** Where the files of a model come from, always of a fixed version: a file with its SHA-256, which is unpacked if it is an archive, or a repo at Hugging Face with its commit. */
type Source = { readonly url: string; readonly checksum: string } | { readonly repo: string; readonly commit: string };

interface Installation {
  readonly environment: EnvironmentName;
  /** What the program of the environment runs it with. Models of the same family have the same. */
  readonly engine: string;
  readonly source: Source;
  /** Whether it is loaded once when it is installed, since the first time takes minutes, while it is compiled. */
  readonly isCompiledFirst?: boolean;
}

const releases = "https://github.com/k2-fsa/sherpa-onnx/releases/download";
const installations: Record<ModelId, Installation> = {
  "parakeet-v3": {
    environment: "processor", engine: "parakeet",
    source: { url: `${releases}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2`, checksum: "45894326b0394a80b928be7f80dad937e94275acd0ebbd8de356c95f4d539f9d" },
  },
  "parakeet-v2": {
    environment: "processor", engine: "parakeet",
    source: { url: `${releases}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2`, checksum: "32138e576b4f074155bb3c51f3a7c242c741948b5fce2c6e670cfbf43ccd4775" },
  },
  "pocket-tts-int8": {
    environment: "processor", engine: "pocket",
    source: { url: `${releases}/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2`, checksum: "f4da7c7bd465f7b91e89191487fe90504396a51d6f0bcf94d0787633e2657293" },
  },
  dpdfnet: {
    environment: "processor", engine: "dpdfnet",
    source: { url: `${releases}/speech-enhancement-models/dpdfnet2_48khz_hr.onnx`, checksum: "0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928" },
  },
  voxcpm: { environment: "voxcpm", engine: "voxcpm", isCompiledFirst: true, source: { repo: "openbmb/VoxCPM2", commit: "7936080b41163874f38610f46f438e2c0757f9fd" } },
  edda: { environment: "omnivoice", engine: "whisper", source: { repo: "danish-foundation-models/edda-v0.2", commit: "698f8d04b5970f963d31c4079c05a76fa7f4f5bb" } },
  omnivoice: { environment: "omnivoice", engine: "omnivoice", source: { repo: "k2-fsa/OmniVoice", commit: "3fc979d1cd72492cd679c5ac2611e0d7ac047ba1" } },
};
const modelIds = Object.keys(installations) as ModelId[];
/** What the programs are told of the models of an environment, as JSON. */
const toldAbout = (environment: string) => JSON.stringify(Object.fromEntries(modelIds.filter((id) => installations[id].environment === environment).map((id) => [id, { engine: installations[id].engine, ...installations[id].source }])));
export const isCompiledFirst = (model: ModelId) => installations[model].isCompiledFirst === true;

/** How the models are installed and run. The tests have a made-up one, which installs nothing. */
export interface Runtime {
  environmentOf(model: ModelId): string;
  /** What starts the program with the models of an environment. */
  serverOf(environment: string): { command: string[]; environment?: Record<string, string> };
  isInstalled(model: ModelId): Promise<boolean>;
  /** Tells what it does while it does it. Fails with what went wrong. */
  install(model: ModelId, tell: (progress: string) => void): Promise<void>;
  /** Removes the files of the model, but not packages that others use too. */
  uninstall(model: ModelId): Promise<void>;
}

/** Installs with `uv`, which also gets Python. Everything is below `folder`. */
export function createRuntime(folder: string): Runtime {
  const programs = join(import.meta.dir, "..", "..", "python");
  const models = join(folder, "models");
  const place = (name: string) => join(folder, "environments", name);
  const pythonIn = (name: string) => join(place(name), ...(process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"]));
  /** What says that a model is installed, and which version. */
  const mark = (model: ModelId) => Bun.file(join(folder, "installed", `${model}.json`));
  const versionOf = (model: ModelId) => JSON.stringify(environments[installations[model].environment].packages);
  const variables = (name: EnvironmentName) => ({
    HF_HOME: join(models, "huggingface"),
    HF_HUB_DISABLE_TELEMETRY: "1",
    PYTHONUTF8: "1",
    ...(environments[name] as Environment).variables,
  });

  async function run(command: readonly string[], environment: Record<string, string>, tell: (progress: string) => void) {
    const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("F1_")));
    let child: Bun.Subprocess<"ignore", "pipe", "pipe">;
    try {
      child = Bun.spawn([...command], { env: { ...inherited, ...environment }, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true });
    } catch (error) {
      if (command[0] === "uv") throw new Error("The program uv is missing on the computer that F1 runs on. It gets Python and the packages, and is found at https://docs.astral.sh/uv");
      throw error;
    }
    installing.add(child);
    const last: string[] = [];
    const follow = async (output: ReadableStream<Uint8Array>) => {
      const decoder = new TextDecoder();
      for await (const piece of output) {
        for (const line of decoder.decode(piece, { stream: true }).split(/[\r\n]+/).map((each) => each.trim()).filter(Boolean)) {
          last.push(line);
          if (last.length > 4) last.shift();
          if (line.startsWith("Downloading,") || line === "Unpacking") tell(line);
        }
      }
    };
    const [code] = await Promise.all([child.exited, follow(child.stdout), follow(child.stderr)]);
    installing.delete(child);
    if (code !== 0) throw new Error(last.join(" ") || `It ended with exit code ${code}`);
  }

  return {
    environmentOf: (model) => installations[model].environment,
    serverOf(name) {
      const { file } = environments[name as EnvironmentName];
      // Without the bars that libraries draw while they load a model, which are many lines in the log. The state of the model is on the page.
      return { command: [pythonIn(name), "-I", join(programs, "server.py"), join(programs, file), models, toldAbout(name)], environment: { ...variables(name as EnvironmentName), HF_HUB_OFFLINE: "1", TQDM_DISABLE: "1" } };
    },
    isInstalled: async (model) => (await mark(model).exists()) && (await mark(model).text()) === versionOf(model),
    async install(model, tell) {
      const name = installations[model].environment;
      const { packages, index } = environments[name] as Environment;
      if (!(await Bun.file(pythonIn(name)).exists())) {
        tell("Getting Python");
        await run(["uv", "venv", "--python", python, place(name)], {}, tell);
      }
      tell(index ? "Installing packages, which are several GB" : "Installing packages");
      // The packages for the graphics card are looked for in their own place first, and never replaced by those with the same name elsewhere.
      await run(["uv", "pip", "install", "--python", pythonIn(name), ...(index ? ["--extra-index-url", index] : []), ...packages], { UV_LINK_MODE: "copy" }, tell);
      tell("Downloading the model");
      await mkdir(models, { recursive: true });
      await run([pythonIn(name), "-u", join(programs, "files.py"), models, model, toldAbout(name)], variables(name), tell);
      await Bun.write(mark(model), versionOf(model));
    },
    async uninstall(model) {
      await rm(mark(model).name!, { force: true });
      const { environment, source } = installations[model];
      const remove = (path: string) => rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      await remove("repo" in source ? join(models, "huggingface", "hub", `models--${source.repo.replace("/", "--")}`) : join(models, model));
      if (environment === "processor") return;
      // The packages for the graphics card are several GB, so they go with the last model that needs them.
      const others = await Promise.all(modelIds.filter((id) => id !== model && installations[id].environment === environment).map((id) => mark(id).exists()));
      if (!others.includes(true)) await remove(place(environment));
    },
  };
}

/** Removes the files of models that F1 no longer has. */
export async function removeReplacedModels(folder: string): Promise<void> {
  for (const id of Object.keys(replacedModels)) {
    await rm(join(folder, "models", id), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    await rm(join(folder, "installed", `${id}.json`), { force: true });
  }
}

const installing = new Set<Bun.Subprocess>();
/** Ends what is being installed, before the program itself ends. */
export function stopInstalling(): void {
  for (const child of installing) child.kill();
}
