import { expect, test } from "bun:test";
import { describeBrowser } from "../src/loader/describe-browser.ts";

const brands = (...names: string[]) => names.map((brand) => ({ brand }));

test("a browser that tells its model is described by it", () => {
  const told = { platform: "Android", brands: brands("Not(A:Brand", "Chromium", "Google Chrome") };
  expect(describeBrowser("", { ...told, model: "SM-X200" })).toBe("SM-X200, Chrome");
  expect(describeBrowser("", { ...told, model: "" })).toBe("Android, Chrome");
  expect(describeBrowser("", { platform: "Windows", brands: brands("Microsoft Edge", "Chromium", "Not A;Brand"), model: "" })).toBe("Windows, Edge");
  // It says no more than that, such as one that somebody has built.
  expect(describeBrowser("", { platform: "Linux", brands: brands("Chromium", "Not A;Brand") })).toBe("Linux, Chromium");
});

test("another browser is described by its user agent", () => {
  const cases = {
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0": "Windows, Firefox",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1": "iPhone, Safari",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15": "Mac, Safari",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0": "Windows, Edge",
    // Chrome hides the model over HTTP.
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36": "Android, Chrome",
    // As a kiosk browser on a tablet.
    "Mozilla/5.0 (Linux; Android 13; SM-T510 Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Safari/537.36": "SM-T510, Chrome",
    "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0": "Linux, Firefox",
  };
  for (const [userAgent, description] of Object.entries(cases)) expect(describeBrowser(userAgent)).toBe(description);
});

test("one that says nothing known has no description", () => {
  expect(describeBrowser("Something else")).toBeUndefined();
});
