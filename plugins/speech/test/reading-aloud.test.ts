import { expect, test } from "bun:test";
import { spokenText } from "../src/ui/spoken-text.ts";

test("only what is worth hearing is read aloud", () => {
  expect(spokenText("## Done\n\nI changed **two** files in `src`:\n\n- the *hub*\n- [the guide](docs/guide.md)\n\n```ts\nconst x = 1;\n```\nSee https://example.org/a?b=1 for more.")).toBe("Done\nI changed two files in src:\nthe hub\nthe guide\nSee for more.");
  expect(spokenText("```\nonly code")).toBe("");
  expect(spokenText("| Name | Size |\n| --- | --- |\n| snake_case | 3 |")).toBe("Name , Size\nsnake case , 3");
});
