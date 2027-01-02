// @always It reads the components and the texts of the whole repo.
import { expect, test } from "bun:test";
import { filesIn, root } from "../modules.ts";

/** What the page shows while something is done is a `ProgressText`, and these are the places that may write it themselves. */
const ownProgress = ["framework/main-frame/src/controls/ProgressText.vue"];

/** Terms that were replaced by the established ones, with what is written instead. See GLOSSARY.md and docs/design/ui-texts.md. */
const replacedTerms: readonly (readonly [RegExp, string])[] = [
  [/hold to talk/i, "push to talk"],
  [/earlier history/i, "backfill"],
  [/recording polic(y|ies)/i, "retention policy"],
  [/description file/i, "manifest"],
  [/\bput(s|ting)? back\b/i, "restore"],
  [/\bshuts? out\b|\bshut (F1|it|the client|an agent) out\b/i, "disable or ban"],
  [/Nobody listens/, "no subscriber"],
  [/["'>`](It d|D)oes not answer["'<`]/, "offline"],
  [/those of F1 \(/, "system objects"],
  [/["'>`](Lying|Upright)["'<`]|, (lying|upright)\b/, "landscape or portrait"],
  [/label="Format"|>\s*Format\b/, "aspect ratio"],
  [/`Level of \$|highest level is/, "severity"],
  [/\b(a|its|the|deployed) drawing (of the flow|without|before|from|becomes)|\bdeployed drawing\b|\b(below|removed from) the drawing\b|Drawing of the flow/, "flow graph"],
  [/ready-made/i, "built-in"],
  [/generic look/i, "default UI"],
  [/\bvalue looks?\b/i, "value renderer"],
  [/\bcall-outs?\b/i, "outgoing call"],
  [/navigation column/i, "sidebar"],
];

const files = ["framework", "plugins", "apps"].flatMap((folder) => filesIn("**/src/**/*.{ts,vue}", folder).map((file) => `${folder}/${file.replace(`${folder}/`, "")}`));
const withoutComments = (text: string) => text.replace(/<style[\s\S]*?<\/style>|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*$/gm, "");
const texts = new Map(await Promise.all(files.map(async (file) => [file, withoutComments(await Bun.file(`${root}/${file}`).text())] as const)));

test("the components of all packages are read", () => {
  expect([...texts.keys()].filter((file) => file.endsWith(".vue")).length).toBeGreaterThan(200);
});

test("everything that is waited for is shown with ProgressText", () => {
  const wrong = [...texts].filter(([file]) => file.endsWith(".vue") && !ownProgress.includes(file)).flatMap(([file, text]) => [...text.matchAll(/\b[A-Z][a-z]+ing …/g)].map(([found]) => `${file}: ${found}`));
  expect(wrong).toEqual([]);
});

test("no text on a page uses a term that was replaced", () => {
  const wrong = [...texts].flatMap(([file, text]) => replacedTerms.flatMap(([term, instead]) => (term.test(text) ? [`${file}: ${term.exec(text)![0]}, which is ${instead}`] : [])));
  expect(wrong).toEqual([]);
});
