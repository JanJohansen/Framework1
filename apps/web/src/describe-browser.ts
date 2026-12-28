/** What a browser that is built on Chromium tells about itself, in `navigator.userAgentData`. */
export interface BrowserFacts {
  readonly platform?: string;
  readonly brands?: readonly { readonly brand: string }[];
  /** Such as `SM-X200`. Mostly only on Android, and only over HTTPS. */
  readonly model?: string;
}

/** The first that fits counts, since most browsers also say that they are others. */
const browsers: readonly [RegExp, string][] = [
  [/Edg|Microsoft Edge/, "Edge"],
  [/SamsungBrowser|Samsung Internet/, "Samsung Internet"],
  [/OPR|Opera/, "Opera"],
  [/Brave/, "Brave"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Chromium|Android WebView/, "Chromium"],
  [/Safari/, "Safari"],
];
const systems: readonly [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS|Chrome OS/, "Chrome OS"],
  [/Mac/, "Mac"],
  [/Linux|X11/, "Linux"],
];
const firstIn = (text: string, known: readonly [RegExp, string][]) => known.find(([pattern]) => pattern.test(text))?.[1];

/** What a person can recognise a browser by, such as `SM-X200, Chrome` or `Windows, Edge`. `undefined` when it says nothing that is known. */
export function describeBrowser(userAgent: string, { platform, brands, model }: BrowserFacts = {}): string | undefined {
  // Browsers that hide the model write K instead.
  const modelInText = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(userAgent)?.[1];
  const device = model || (modelInText !== "K" && modelInText) || firstIn(platform || userAgent, systems);
  const browser = firstIn(brands?.map(({ brand }) => brand).join("; ") || userAgent, browsers);
  return [device, browser].filter(Boolean).join(", ") || undefined;
}

/** Describes the browser that shows this page. */
export async function describeThisBrowser(): Promise<string | undefined> {
  const { userAgent, userAgentData } = navigator as Navigator & { userAgentData?: BrowserFacts & { getHighEntropyValues(wanted: string[]): Promise<BrowserFacts> } };
  // A browser can refuse to tell more.
  const more = await userAgentData?.getHighEntropyValues(["model"]).catch(() => undefined);
  return describeBrowser(userAgent, { platform: userAgentData?.platform, brands: userAgentData?.brands, model: more?.model });
}
