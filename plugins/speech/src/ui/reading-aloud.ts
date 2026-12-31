import type { Manner } from "../types/index.ts";
import { rememberedInBrowser } from "./remembered.ts";

/** Whether what is said in writing is read aloud in this browser, and how. The user chooses it on the page Speech, or with the button of `ReadAloud`. */
export const readingAloud = rememberedInBrowser<Manner & { isOn: boolean }>("reading-aloud", { isOn: false, model: "voxcpm", language: "en" });
