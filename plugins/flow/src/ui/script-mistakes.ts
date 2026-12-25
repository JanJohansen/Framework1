import { shallowReactive } from "vue";
import { isSameContent, type ScriptContent } from "../types/script-types.ts";

/** Something in the code of a script that the check has found. The script can still run. */
export interface Mistake {
  readonly line: number;
  readonly text: string;
}

/**
 * What was found in the scripts of a flow that have been opened, by the IDs of their nodes. The check comes with the editor of the code, so nothing is known
 * about a script that nobody has opened. It counts only for the ports and the code that were checked.
 */
export function createScriptMistakes() {
  const checked = shallowReactive(new Map<string, { content: ScriptContent; mistakes: readonly Mistake[] }>());
  return {
    set: (id: string, content: ScriptContent, mistakes: readonly Mistake[]) => void checked.set(id, { content, mistakes }),
    /** Says in one line what is wrong with the script as it is now. While it is open, the last answer counts until the next one comes. */
    textFor(id: string, content: ScriptContent | undefined, isOpen: boolean): string | undefined {
      const found = checked.get(id);
      if (!found || !content || (!isOpen && !isSameContent(found.content, content))) return undefined;
      const [first, ...others] = found.mistakes;
      return first && `Line ${first.line}: ${first.text}${others.length > 0 ? ` There ${others.length === 1 ? "is" : "are"} ${others.length} more` : ""}`;
    },
  };
}
