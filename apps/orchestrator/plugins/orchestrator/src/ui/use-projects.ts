import { computed, type ComputedRef } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { projectTypeName } from "../types/own-types.ts";
import { byNumber, keyOf, valuesOf } from "./use-agents.ts";

export interface ShownProject {
  readonly id: string;
  /** What the address has, such as `project-3`. */
  readonly key: string;
  readonly name: string;
  readonly folder: string;
  readonly branch: string;
  readonly allowedCommands: readonly string[];
  readonly ownFolders: boolean;
  readonly newFolderCommand: string;
}

export function useProjects(): ComputedRef<readonly ShownProject[]> {
  const projects = useF1().subscribe({ type: projectTypeName }, ["outputs"]);
  return computed(() => Object.entries(projects.data).map(([id, { name, outputs }]) => ({ ...valuesOf(outputs), id, key: keyOf(id), name: name ?? id }) as unknown as ShownProject).sort(byNumber));
}
