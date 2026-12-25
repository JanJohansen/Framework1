import { onScopeDispose } from "vue";
import type { Scope } from "@f1/sdk";
import type { FindValueType } from "./replace-object.ts";

/** Finds what the value types of the plugins are based on, which decides what can be linked. Call it in `setup`. */
export function useValueTypes(f1: Scope): FindValueType {
  const own = f1.scope();
  onScopeDispose(own.close);
  const valueTypes = own.subscribe({ type: "value-type@1" }, ["definition"]);
  return (name) => (valueTypes.data[`value-type/${name}`]?.definition as { valueType?: unknown } | undefined)?.valueType;
}
