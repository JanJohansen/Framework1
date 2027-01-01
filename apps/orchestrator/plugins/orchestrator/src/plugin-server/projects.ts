import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { defineType, F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { runCommand } from "@orchestrator/sdk/commands";
import { projectTypeName } from "../types/own-types.ts";
import { possibleFolder } from "./folder.ts";
import { addWorktree, beginningOf, branchOf, changesIn, changesOf, commitAll, hasBranch, mergeTask, prepareRepo, removeWorktree } from "./git.ts";

const name = { type: "string@1", maxLength: 80 } as const;
const texts = { type: "list@1", items: "string@1" } as const;
const allowedCommands = { valueType: texts, name: "Allowed commands", description: "Those that agents run without asking in this project. Such a command runs what an agent has just written" } as const;
const ownFolders = { valueType: "boolean@1", name: "A folder for each task", description: "Each task has a Git worktree of its own. Otherwise all share the folder of the project, and only one task at a time is worked on" } as const;

const newFolderCommand = { valueType: { type: "string@1", maxLength: 1000 }, name: "Command for a new folder", description: "F1 runs it in each new folder of a task before the agent begins, such as bun install. Empty when there is none" } as const;

const projectType = defineType({
  name: projectTypeName,
  names: { one: "Project", several: "Projects" },
  description: "A folder with a Git repo that teams work on",
  outputs: {
    folder: { portType: "state", valueType: "string@1", name: "Folder", description: "Where the repo is" },
    branch: { portType: "state", valueType: "string@1", name: "Main branch", description: "What approved tasks are merged into" },
    allowedCommands: { portType: "state", ...allowedCommands },
    ownFolders: { portType: "state", ...ownFolders },
    newFolderCommand: { portType: "state", ...newFolderCommand },
  },
  calls: {
    save: { name: "Save", description: "Tasks that have been begun keep the folder that they have", forAdministrators: true, arguments: { name: { valueType: name }, allowedCommands, ownFolders, newFolderCommand: { ...newFolderCommand, optional: true } } },
    remove: { name: "Remove", description: "Only when no team uses it. The folder stays as it is", forAdministrators: true },
  },
});

const makerType = defineType({
  name: "orchestrator.projects@1",
  names: { one: "Maker of projects" },
  isSystem: true,
  description: "Makes a folder into a project, and gives it a Git repo if it has none",
  outputs: { made: { portType: "state", valueType: "number@1", name: "Created", description: "How many have been created in total. The number of a removed one is not reused" } },
  calls: {
    look: {
      name: "Look at a folder",
      description: "Tells which files would be put in Git if the folder became a project: at most 500 of them as `files`, how many there are as `count`, and `agreed`, which goes to create",
      forAdministrators: true,
      arguments: { folder: { valueType: "string@1", description: "The whole path of a folder on the computer of F1" } },
      result: "json@1",
    },
    create: {
      name: "Create a project",
      description: "Returns its ID",
      forAdministrators: true,
      arguments: { name: { valueType: name, description: "That of the folder when it is empty" }, folder: { valueType: "string@1", description: "The whole path of a folder on the computer of F1. Either a Git repo that has the main branch checked out, or any other, also one that is not there yet" }, files: { valueType: "string@1", optional: true, description: "What look gave as `agreed`, when the files that are not in Git yet are to be put there" } },
      result: "string@1",
    },
  },
});

/** What is saved of a project. */
interface Kept {
  readonly name: string;
  readonly folder: string;
  readonly branch: string;
  readonly allowedCommands: readonly string[];
  readonly ownFolders: boolean;
  /** Empty when there is none. */
  readonly newFolderCommand: string;
}

/** Where a task is worked on. `branch` is missing when the task shares the folder of the project. */
export interface TaskPlace {
  readonly folder: string;
  readonly branch?: string;
}

/** One project, with what is done in its repo for the tasks. Get it with `get` of `Projects`. */
export interface Project extends Kept {
  readonly id: string;
  /** For "Always allow this". */
  setAllowedCommands(commands: readonly string[]): void;
  /** The folder of a task, which is made if it is not there. `task` is the last part of its ID, such as `task-3`. One that has been begun says whether its folder is its own, since the project can have been changed. */
  placeFor(task: string, isOwn?: boolean): Promise<TaskPlace>;
  /** Runs the command for a new folder in the place. Fails with what the command said. */
  prepare(place: TaskPlace, signal: AbortSignal): Promise<void>;
  /** Saves what an agent has done in the place as a commit in the branch of the task, and says whether there was anything. In a shared folder nothing is committed. */
  commit(place: TaskPlace, message: string, author: string): Promise<boolean>;
  /** What the task changes, as Git shows it. */
  changes(place: TaskPlace): Promise<string>;
  /**
   * Merges the task into the main branch of the folder, and removes the place of the task. With `conflicts`, nothing is merged, and these files in the place have both versions
   * with the marks of Git. In a shared folder there is nothing to merge.
   */
  finish(place: TaskPlace, message: string): Promise<{ conflicts: readonly string[] }>;
}

/** The projects. Get them with `startProjects`, which announces those from the last time. */
export interface Projects {
  get(id: string): Project | undefined;
}

export interface ProjectsOptions {
  /** The objects from the last time, by their IDs. */
  readonly saved: ReadonlyMap<string, LiveObject>;
  /** The names of the teams that use it, which keep it from being removed. */
  usersOf(id: string): readonly string[];
  onAllowedCommands(project: Project): void;
}

/** How many files are named when a folder is looked at. */
const mostShown = 500;
/** In minutes. Packages can take long to download. */
const longestPreparing = 15;
/** How many characters of what a command that failed said are shown. The reason is usually at the end. */
const mostSaid = 600;
/** Who a merge and the first commit of an empty project are by, in Git. */
const merger = "Agents 1";

export function startProjects(f1: Client, { saved, usersOf, onAllowedCommands }: ProjectsOptions): Projects {
  const projects = new Map<string, Project>();
  /** Git allows one change of a repo at a time. */
  const working = new Map<string, Promise<unknown>>();
  function oneAtATime<Result>(folder: string, act: () => Promise<Result>): Promise<Result> {
    const next = (working.get(folder) ?? Promise.resolve()).then(act, act);
    working.set(folder, next.catch(() => {}));
    return next;
  }

  function start(id: string, first: Kept) {
    let kept = first;
    const change = (changes: Partial<Kept>) => {
      const before = kept.allowedCommands;
      kept = { ...kept, ...changes };
      object.patch(described(kept));
      if (!Bun.deepEquals(before, kept.allowedCommands)) onAllowedCommands(project);
    };
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [projectType],
      persist: true,
      ...described(kept),
      onCall: {
        save: ({ name, allowedCommands, ownFolders, newFolderCommand }) =>
          change({ name: nameFrom(name, "A project"), allowedCommands: commandsIn(allowedCommands), ownFolders, ...(newFolderCommand !== undefined && { newFolderCommand: newFolderCommand.trim() }) }),
        remove() {
          const users = usersOf(id);
          if (users.length > 0) throw new F1Error("conflict", `It is used by ${users.join(", ")}`);
          projects.delete(id);
          object.remove();
        },
      },
    });
    const project: Project = {
      id,
      get name() { return kept.name; },
      get folder() { return kept.folder; },
      get branch() { return kept.branch; },
      get allowedCommands() { return kept.allowedCommands; },
      get ownFolders() { return kept.ownFolders; },
      get newFolderCommand() { return kept.newFolderCommand; },
      setAllowedCommands: (commands) => change({ allowedCommands: commandsIn(commands) }),
      placeFor: (task, isOwn = kept.ownFolders) => oneAtATime(kept.folder, async () => {
        if (!isOwn) return { folder: kept.folder };
        // Beside the project and not in it, where the tools of the project would look into it.
        const all = join(dirname(kept.folder), `${basename(kept.folder)}-tasks`);
        await mkdir(all, { recursive: true });
        const place = { folder: join(all, task), branch: `agents/${task}` };
        await addWorktree(kept.folder, place.folder, place.branch, kept.branch);
        return place;
      }),
      async prepare({ folder }, signal) {
        const command = kept.newFolderCommand;
        const { output, failed } = await runCommand(command, folder, signal, longestPreparing);
        if (failed) throw new F1Error("failed", `“${command}” failed in the new folder:\n${output.length > mostSaid ? `… ${output.slice(-mostSaid)}` : output}`);
      },
      // Without its folder there is nothing to commit, such as when F1 stopped right after merging it.
      commit: async ({ folder, branch }, message, author) => branch !== undefined && existsSync(folder) && oneAtATime(kept.folder, () => commitAll(folder, message, author)),
      changes: ({ folder, branch }) => (branch === undefined ? changesIn(folder) : changesOf(kept.folder, branch, kept.branch)),
      finish: ({ folder, branch }, message) => oneAtATime(kept.folder, async () => {
        if (branch === undefined) return { conflicts: [] };
        // Its branch is only removed when it has been merged.
        if (!existsSync(folder) && !(await hasBranch(kept.folder, branch))) return { conflicts: [] };
        const result = await mergeTask(kept.folder, { path: folder, branch, into: kept.branch, message, author: merger });
        if (result.conflicts.length === 0) await removeWorktree(kept.folder, folder, branch).catch((error: Error) => console.error(`${folder} stays, although its task is merged: ${error.message}`));
        return result;
      }),
    };
    projects.set(id, project);
  }

  let made = (saved.get(`${f1.name}/projects`)?.outputs.made?.value as number | undefined) ?? 0;
  const maker = f1.announce("projects", {
    type: [makerType],
    name: "Projects",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      async look({ folder }) {
        const { files = [], agreed = "" } = (await beginningOf(possibleFolder(folder))) ?? {};
        return { files: files.slice(0, mostShown), count: files.length, agreed };
      },
      async create({ name, folder: given, files }) {
        const folder = possibleFolder(given);
        const other = [...projects.values()].find((project) => project.folder === folder);
        if (other) throw new F1Error("conflict", `${other.name} has this folder already`);
        await prepareRepo(folder, merger, files);
        const branch = await branchOf(folder);
        const id = `${f1.name}/project-${++made}`;
        maker.patch({ outputs: { made: { value: made } } });
        start(id, { name: nameFrom(name.trim() || basename(folder), "A project"), folder, branch, allowedCommands: [], ownFolders: true, newFolderCommand: "" });
        return id;
      },
    },
  });
  for (const [id, { type, name, outputs }] of saved) {
    if (!type.includes(projectTypeName)) continue;
    const value = <Value>(output: string) => outputs[output]?.value as Value;
    start(id, { name: name ?? id, folder: value("folder"), branch: value("branch"), allowedCommands: value("allowedCommands"), ownFolders: value("ownFolders"), newFolderCommand: value<string | undefined>("newFolderCommand") ?? "" });
  }
  return { get: (id) => projects.get(id) };
}

const described = ({ name, folder, branch, allowedCommands, ownFolders, newFolderCommand }: Kept) => ({
  name, outputs: { folder: { value: folder }, branch: { value: branch }, allowedCommands: { value: [...allowedCommands] }, ownFolders: { value: ownFolders }, newFolderCommand: { value: newFolderCommand } },
});

const commandsIn = (given: readonly string[]) => [...new Set(given.map((command) => command.trim()).filter(Boolean))];
