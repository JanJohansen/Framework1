/** How each model is installed and run. Its versions are fixed here, so that every home gets what has been tried. */
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { ModelId } from "../types/catalog.ts";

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
  },
  omnivoice: {
    file: "with_omnivoice.py",
    packages: ["torch==2.8.0+cu128", "torchaudio==2.8.0+cu128", "omnivoice==0.2.1", "transformers==5.27.1"],
    index: cuda,
    // It otherwise downloads code that needs Triton, and does not start without it.
    variables: { USE_HUB_KERNELS: "NO" },
  },
} as const satisfies Record<string, Environment>;

export type EnvironmentName = keyof typeof environments;

const environmentOf: Record<ModelId, EnvironmentName> = { "parakeet-v3": "processor", "parakeet-v2": "processor", "pocket-tts": "processor", dpdfnet: "processor", voxcpm: "voxcpm", omnivoice: "omnivoice" };
/** Which files a model has, when they have been replaced by others since it was first in F1. It then has to be installed again. */
const filesOf: Partial<Record<ModelId, readonly string[]>> = { "pocket-tts": ["with 32 bits"] };
/** Those that are loaded once when they are installed, since the first time takes minutes, while they are compiled. */
export const isCompiledFirst = (model: ModelId) => model === "voxcpm";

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
  const versionOf = (model: ModelId) => JSON.stringify([...environments[environmentOf[model]].packages, ...(filesOf[model] ?? [])]);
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
    environmentOf: (model) => environmentOf[model],
    serverOf(name) {
      const { file } = environments[name as EnvironmentName];
      return { command: [pythonIn(name), "-I", join(programs, "server.py"), join(programs, file), models], environment: { ...variables(name as EnvironmentName), HF_HUB_OFFLINE: "1" } };
    },
    isInstalled: async (model) => (await mark(model).exists()) && (await mark(model).text()) === versionOf(model),
    async install(model, tell) {
      const name = environmentOf[model];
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
      await run([pythonIn(name), "-u", join(programs, "files.py"), models, model], variables(name), tell);
      await Bun.write(mark(model), versionOf(model));
    },
    async uninstall(model) {
      await rm(mark(model).name!, { force: true });
      const name = environmentOf[model];
      if (name === "processor") return rm(join(models, model), { recursive: true, force: true });
      await rm(place(name), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      const repo = { voxcpm: "models--openbmb--VoxCPM2", omnivoice: "models--k2-fsa--OmniVoice" }[name];
      await rm(join(models, "huggingface", "hub", repo), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

const installing = new Set<Bun.Subprocess>();
/** Ends what is being installed, before the program itself ends. */
export function stopInstalling(): void {
  for (const child of installing) child.kill();
}
