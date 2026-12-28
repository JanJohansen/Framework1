import { editor as editors, MarkerSeverity, Uri, type IDisposable } from "monaco-editor/editor";
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/typescript/register";
import { getTypeScriptWorker, typescriptDefaults } from "monaco-editor/languages/features/typescript/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import TypeScriptWorker from "monaco-editor/language/typescript/ts.worker?worker";
import type { Settings } from "../types/block-types.ts";
import { declarationsFor, scriptChecks } from "../types/script-declarations.ts";
import type { Mistake } from "./script-mistakes.ts";

/**
 * The editor of the code of one script, which is Monaco. This file brings all of Monaco with it, so load it with `import()` and only when a script is
 * opened. What Monaco is told about the ports counts for the whole page, so there is one editor at a time. End it with `dispose`.
 */
export interface ScriptEditor {
  /** Shows other code, when it was changed outside the editor. The cursor stays on its line, and it can be undone here. */
  setCode(code: string): void;
  /** Tells which ports there are now. */
  setPorts(settings: Settings): void;
  setReadOnly(isReadOnly: boolean): void;
  /** Where the user was last, or nothing if they have not been in the code. */
  cursor(): number | undefined;
  /** Moves the cursor to a place in the code, and gives the editor the focus. */
  goTo(place: number): void;
  focus(): void;
  hasFocus(): boolean;
  dispose(): void;
}

export interface ScriptEditorOptions {
  code: string;
  settings: Settings;
  isReadOnly: boolean;
  /** For screen readers. */
  label: string;
  /** The user has changed the code. */
  onChange(code: string): void;
  /** The code has been checked. The list is empty when nothing is wrong. */
  onChecked(mistakes: readonly Mistake[]): void;
}

(globalThis as { MonacoEnvironment?: object }).MonacoEnvironment = { getWorker: (_: string, language: string) => (language === "typescript" ? new TypeScriptWorker() : new EditorWorker()) };
typescriptDefaults.setCompilerOptions({ ...scriptChecks, lib: ["esnext"], allowNonTsExtensions: true });
// It would otherwise fade `setup` and `cleanup`, since nothing in the script itself uses them.
typescriptDefaults.setDiagnosticsOptions({ noSuggestionDiagnostics: true });

/** The file that declares the ports. */
const portsAddress = Uri.parse("file:///ports.d.ts");
let lastScript = 0;
/** The scripts that were left before their last change had been checked. */
let leaving: Promise<void> = Promise.resolve();

/** Wait for this before another script is opened, since that one has other ports, and what was left would be checked with them. */
export const lastCheck = () => leaving;

const inOrder = (mistakes: Mistake[]) => mistakes.sort((one, other) => one.line - other.line);

/** Makes the editor in an element that is on the page and has a size. */
export function createScriptEditor(place: HTMLElement, { code, settings, isReadOnly, label, onChange, onChecked }: ScriptEditorOptions): ScriptEditor {
  const address = Uri.parse(`file:///script-${++lastScript}.ts`);
  const model = editors.createModel(code, "typescript", address);
  // It would otherwise be that of the computer when the code has only one line.
  model.setEOL(editors.EndOfLineSequence.LF);
  model.updateOptions({ tabSize: 2, insertSpaces: true, bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false } });
  /** Whether something has changed since the last check. */
  let isChanged = false;
  let ports: IDisposable | undefined;
  let described: string | undefined;
  function setPorts(now: Settings) {
    const text = declarationsFor(now);
    if (text === described) return;
    described = text;
    isChanged = true;
    // Monaco makes a model of the file when a mistake points at a port that is declared in it. The check would keep using that copy.
    editors.getModel(portsAddress)?.dispose();
    // A new version of the same file takes the place of the earlier one.
    ports = typescriptDefaults.addExtraLib(text, portsAddress.toString());
  }
  setPorts(settings);

  const stopFollowingColours = followColours(place);
  const editor = editors.create(place, {
    model,
    readOnly: isReadOnly,
    domReadOnly: isReadOnly,
    ariaLabel: label,
    // Its messages for screen readers would otherwise be outside the plugin, where its styles do not hide them.
    ariaContainerElement: place,
    automaticLayout: true,
    fixedOverflowWidgets: true,
    fontFamily: "ui-monospace, Consolas, monospace",
    fontSize: 13,
    folding: false,
    glyphMargin: false,
    lineDecorationsWidth: 8,
    lineNumbersMinChars: 3,
    minimap: { enabled: false },
    overviewRulerLanes: 0,
    padding: { top: 6, bottom: 6 },
    scrollBeyondLastLine: false,
    scrollbar: { alwaysConsumeMouseWheel: false },
    stickyScroll: { enabled: false },
  });

  let isFromOutside = false;
  let hasBeenIn = false;
  editor.onDidFocusEditorText(() => (hasBeenIn = true));
  model.onDidChangeContent(() => {
    isChanged = true;
    if (!isFromOutside) onChange(model.getValue());
  });
  let clearing: ReturnType<typeof setTimeout> | undefined;
  function report(mistakes: readonly Mistake[]) {
    isChanged = false;
    onChecked(mistakes);
  }
  const markers = editors.onDidChangeMarkers((changed) => {
    if (!changed.some((each) => each.toString() === address.toString())) return;
    const errors = editors.getModelMarkers({ resource: address }).filter(({ severity }) => severity === MarkerSeverity.Error);
    clearTimeout(clearing);
    // Monaco also forgets everything for a moment when the ports have changed, and then checks again.
    if (errors.length === 0) clearing = setTimeout(report, 300, []);
    // Only the first line of what TypeScript says. The rest explains it in detail, and is shown in the editor.
    else report(inOrder(errors.map(({ startLineNumber, message }) => ({ line: startLineNumber, text: message.split("\n")[0]! }))));
  });
  /** Checks at once. Monaco itself waits until the user pauses, and says nothing when there is nothing wrong. */
  async function checkNow() {
    const script = await (await getTypeScriptWorker())(address);
    const found = (await Promise.all([script.getSyntacticDiagnostics(address.toString()), script.getSemanticDiagnostics(address.toString())])).flat();
    // 1 is an error, and the others are advice.
    const errors = found.filter(({ category }) => category === 1);
    report(inOrder(errors.map(({ start = 0, messageText }) => ({ line: model.getPositionAt(start).lineNumber, text: typeof messageText === "string" ? messageText : messageText.messageText }))));
  }

  return {
    setPorts,
    setCode(next) {
      const [from, to] = [model.getValue(), next.replaceAll("\r\n", "\n")];
      if (from === to) return;
      // Only what differs is replaced, so that a cursor before or after it follows by itself.
      let start = 0;
      while (start < from.length && from[start] === to[start]) start++;
      let end = 0;
      while (end < Math.min(from.length, to.length) - start && from.at(-1 - end) === to.at(-1 - end)) end++;
      const [first, last] = [model.getPositionAt(start), model.getPositionAt(from.length - end)];
      const cursor = editor.getPosition()!;
      const isInside = first.isBefore(cursor) && cursor.isBefore(last);
      isFromOutside = true;
      try {
        model.pushStackElement();
        model.pushEditOperations([], [{ range: { startLineNumber: first.lineNumber, startColumn: first.column, endLineNumber: last.lineNumber, endColumn: last.column }, text: to.slice(start, to.length - end) }], () => null);
        model.pushStackElement();
      } finally {
        isFromOutside = false;
      }
      if (isInside) editor.setPosition(model.validatePosition(cursor));
    },
    setReadOnly: (readOnly) => editor.updateOptions({ readOnly, domReadOnly: readOnly }),
    cursor: () => (hasBeenIn ? model.getOffsetAt(editor.getPosition()!) : undefined),
    goTo(offset) {
      const position = model.getPositionAt(offset);
      editor.setPosition(position);
      editor.revealPositionInCenterIfOutsideViewport(position);
      editor.focus();
    },
    focus: () => editor.focus(),
    hasFocus: () => editor.hasTextFocus(),
    dispose() {
      stopFollowingColours();
      editor.dispose();
      markers.dispose();
      clearTimeout(clearing);
      const end = () => {
        model.dispose();
        ports?.dispose();
      };
      if (!isChanged) return end();
      // Without an answer, nothing is known about the script, as if nobody had opened it.
      leaving = checkNow().catch(() => {}).then(end);
    },
  };
}

/** Gives the editor the colours of the page, now and when the user chooses others. */
function followColours(place: HTMLElement): () => void {
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
  /** What a variable of the page is right now, such as `#171a20`. */
  function colour(variable: string): string {
    const probe = place.ownerDocument.createElement("span");
    probe.style.color = `var(${variable})`;
    place.append(probe);
    canvas.fillStyle = getComputedStyle(probe).color;
    probe.remove();
    canvas.fillRect(0, 0, 1, 1);
    return `#${[...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
  }
  function update() {
    const [background, text, quiet, raised, border, selected, accent] = [colour("--f1-card"), colour("--f1-text"), colour("--f1-quiet"), colour("--f1-raised"), colour("--f1-border"), colour("--f1-selected"), colour("--f1-accent")];
    const isDark = parseInt(background.slice(1, 3), 16) < 128;
    editors.defineTheme("f1", {
      base: isDark ? "vs-dark" : "vs",
      inherit: true,
      // The colours of the page can be read on its background, both in light and in dark.
      rules: Object.entries({ "": text, comment: quiet, keyword: accent, string: colour("--f1-good"), number: colour("--f1-warning"), regexp: colour("--f1-good"), delimiter: text, type: text }).map(([token, foreground]) => ({ token, foreground: foreground.slice(1) })),
      colors: {
        "editor.background": background,
        "editor.foreground": text,
        "editorLineNumber.foreground": quiet,
        "editorLineNumber.activeForeground": text,
        "editorWidget.background": raised,
        "editorWidget.foreground": text,
        "editorWidget.border": border,
        "editorHoverWidget.background": raised,
        "editorSuggestWidget.background": raised,
        "editorSuggestWidget.foreground": text,
        "editorSuggestWidget.selectedBackground": selected,
        "editorSuggestWidget.selectedForeground": text,
        "editorSuggestWidget.highlightForeground": accent,
        "editorSuggestWidget.focusHighlightForeground": accent,
        focusBorder: accent,
      },
    });
    editors.setTheme("f1");
  }
  update();
  const chosen = new MutationObserver(update);
  chosen.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
  const device = matchMedia("(prefers-color-scheme: dark)");
  device.addEventListener("change", update);
  return () => {
    chosen.disconnect();
    device.removeEventListener("change", update);
  };
}
