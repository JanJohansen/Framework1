import { computed, reactive, ref, type ComputedRef, type Ref } from "vue";
import { architectureOf, frameworkOwnerId, layoutArchitecture, type ArchitectureLayout, type ArchitectureLine, type ArchitectureResult } from "./architecture.ts";
import type { ObjectRow } from "./objects.ts";
import type { Program } from "./programs.ts";

/**
 * What Architecture draws and what the user has chosen to see of it. The view keeps it, and not the drawing, so that it is the same when the user comes back
 * from another part of the Explorer. It is made with `useArchitecture`.
 */
export interface Architecture extends ArchitectureResult {
  /** F1 is an owner only when the user asks for it, since its objects are many and are not what the user came for. */
  showsF1: boolean;
  /** Whether the green lines of what users ask for are drawn. They are on at first, since they are part of who uses what. */
  showsRequests: boolean;
  readonly layout: ArchitectureLayout;
  readonly hasOpen: boolean;
  lineOf(id: string | undefined): ArchitectureLine | undefined;
  nameOf(programId: string): string;
  /** Opens a program that is closed, or closes one that is open. All are closed at first. */
  toggle(programId: string): void;
  openAll(): void;
  closeAll(): void;
}

/** Works it out from the programs and the rows of all objects. Call it in `setup`. */
export function useArchitecture(programs: Readonly<Ref<Program[]>>, rows: Readonly<Ref<ObjectRow[]>>, ownedCountOf: ComputedRef<(name: string) => number>): Architecture {
  const showsF1 = ref(false);
  const showsRequests = ref(true);
  const openIds = ref<ReadonlySet<string>>(new Set());
  const ownerById = computed(() => new Map(rows.value.map(({ id, ownerId }) => [id, ownerId])));
  const result = computed(() =>
    architectureOf(
      programs.value,
      (objectId) => ownerById.value.get(objectId) ?? objectId.split("/")[0]!,
      showsF1.value,
      ownedCountOf.value(frameworkOwnerId),
      rows.value,
      openIds.value,
    ),
  );

  return reactive({
    showsF1,
    showsRequests,
    nodes: computed(() => result.value.nodes),
    lines: computed(() => result.value.lines),
    apart: computed(() => result.value.apart),
    layout: computed(() => layoutArchitecture(result.value.nodes, result.value.lines)),
    hasOpen: computed(() => openIds.value.size > 0),
    lineOf: (id: string | undefined) => result.value.lines.find((line) => line.id === id),
    nameOf: (programId: string) => (programId === frameworkOwnerId ? "F1 itself" : (programs.value.find(({ id }) => id === programId)?.name ?? programId)),
    toggle(programId: string) {
      const next = new Set(openIds.value);
      if (!next.delete(programId)) next.add(programId);
      openIds.value = next;
    },
    openAll: () => void (openIds.value = new Set(result.value.nodes.filter(({ usedCount }) => usedCount > 0).map(({ id }) => id))),
    closeAll: () => void (openIds.value = new Set()),
  });
}
