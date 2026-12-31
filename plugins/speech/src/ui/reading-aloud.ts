import { rememberedInBrowser } from "./remembered.ts";

/** Whether what is said in writing is read aloud in this browser. How it sounds is the same in all browsers, and is configured in F1. */
export const readingAloud = rememberedInBrowser<{ isOn: boolean }>("reading-aloud", { isOn: false });
// Until 2026-12-31 the model and the voice were remembered here too.
if (Object.keys(readingAloud.value).length > 1) readingAloud.value = { isOn: readingAloud.value.isOn };
