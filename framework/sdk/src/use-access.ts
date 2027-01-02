import { computed, onScopeDispose, shallowRef, watch } from "vue";
import { accessOfClient, allows, readAccessRules, ruleText, type Access, type AccessedObject, type AccessLevel, type LiveObject } from "@f1/protocol";
import type { Scope } from "./scope.ts";
import type { Subscription } from "./subscriptions.ts";

/**
 * What this browser may do, from the rules of its role. Use it to leave out or disable what F1 would refuse, since F1 always decides. It follows when the browser gets another role, and when
 * the role gets other rules. Call it in `setup`, with what `useF1` returned:
 *
 *     const access = useAccess(f1);
 *     const canChange = computed(() => access.allows(lamp.data, "change"));
 */
export interface PageAccess {
  /** The ID of the role, such as `role/guest`. `undefined` until it is known. */
  readonly role: string | undefined;
  /** What people call the role. */
  readonly roleName: string;
  /** Whether the rules have arrived. Nothing is allowed before. */
  readonly isKnown: boolean;
  /** Waits until they have. */
  readonly ready: Promise<void>;
  /** The level, and which rule decided it. */
  to(object: AccessedObject | undefined): Access;
  /** Whether the browser may do this much with the object. Nothing is allowed with one that is not there. */
  allows(object: AccessedObject | undefined, needed: AccessLevel): boolean;
  /** Why the object may not be used, such as `The role Guest may not use it, because of the tag “protected”`. `undefined` when it may, or when it is not known yet. */
  whyNotUsed(object: AccessedObject | undefined): string | undefined;
}

const nothing: Access = { level: "none", reason: "base" };

export function useAccess(f1: Scope): PageAccess {
  const roleOfClient = f1.subscribe(`client/${f1.name}:outputs.role.value`) as Subscription<string | undefined>;
  const role = shallowRef<Subscription<LiveObject | undefined>>();
  let subscribed: string | undefined;
  function follow(id: string | undefined) {
    if (id === subscribed) return;
    subscribed = id;
    role.value?.cancel();
    role.value = id === undefined ? undefined : (f1.subscribe(id) as Subscription<LiveObject | undefined>);
  }
  watch(() => roleOfClient.data, follow, { immediate: true });
  onScopeDispose(() => role.value?.cancel());

  /** The same object as long as the rules are the same, since it is prepared once for all checks. */
  const rules = computed(() => role.value?.data && readAccessRules(role.value.data.outputs));
  const to = (object: AccessedObject | undefined): Access => (object && rules.value ? accessOfClient({ name: f1.name, role: roleOfClient.data!, rules: rules.value }, object) : nothing);
  const isAllowed = (object: AccessedObject | undefined, needed: AccessLevel) => allows(to(object).level, needed);
  const roleName = () => role.value?.data?.name ?? roleOfClient.data ?? "";

  return {
    get role() {
      return roleOfClient.data;
    },
    get roleName() {
      return roleName();
    },
    get isKnown() {
      return rules.value !== undefined;
    },
    ready: roleOfClient.ready.then(() => {
      follow(roleOfClient.data);
      return role.value?.ready;
    }),
    to,
    allows: isAllowed,
    whyNotUsed: (object) => (object && rules.value && !isAllowed(object, "use") ? `The role ${roleName()} may not use it, because of ${ruleText(to(object).reason)}` : undefined),
  };
}

/** What this browser may do with one object, such as the one that makes the others of a plugin. It subscribes to the object. Call it in `setup`. */
export interface AccessToObject {
  /** Waits until it is known. */
  readonly ready: Promise<void>;
  allows(needed: AccessLevel): boolean;
}

export function useAccessTo(f1: Scope, id: string): AccessToObject {
  const access = useAccess(f1);
  const object = f1.subscribe(id) as Subscription<LiveObject | undefined>;
  return { ready: Promise.all([access.ready, object.ready]).then(() => {}), allows: (needed) => access.allows(object.data, needed) };
}
