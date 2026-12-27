import type { Page } from "./browser.ts";

/** The text on the page with too little contrast, with everything that is behind it and how much of it can be seen through. */
export function findUnreadable(page: Page): Promise<string[]> {
  return page.evaluate(`(() => {
    // One that is mixed in the styles, such as that of a button under the mouse, is given as color(srgb 0.5 0.7 1), from 0 to 1.
    const parse = (colour) => { const [red, green, blue, alpha = 1] = colour.match(/[\\d.]+(e-?\\d+)?/g).map(Number); return { parts: [red, green, blue].map((part) => (colour.startsWith("color(srgb") ? part * 255 : part)), alpha }; };
    const mix = (over, under, alpha) => over.map((part, index) => part * alpha + under[index] * (1 - alpha));
    const luminance = (parts) => parts.map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
    const behind = (element) => {
      if (!element) return [255, 255, 255];
      const { parts, alpha } = parse(getComputedStyle(element).backgroundColor);
      return alpha === 1 ? parts : mix(parts, behind(element.parentElement), alpha);
    };
    const seen = [...document.body.querySelectorAll("*")].filter((element) => element.checkVisibility() && !element.closest(":disabled") && [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim()));
    return seen.flatMap((element) => {
      const back = behind(element);
      let alpha = parse(getComputedStyle(element).color).alpha;
      for (let around = element; around; around = around.parentElement) alpha *= Number(getComputedStyle(around).opacity);
      const [darker, lighter] = [luminance(back), luminance(mix(parse(getComputedStyle(element).color).parts, back, alpha))].sort((a, b) => a - b);
      const contrast = (lighter + 0.05) / (darker + 0.05);
      return contrast < 4.5 ? [element.textContent.trim().slice(0, 30) + ": " + contrast.toFixed(2)] : [];
    });
  })()`);
}

/** What can be touched on the page but is too small for a finger, with its size in pixels. For a page as wide as a phone. */
export function findTooSmall(page: Page): Promise<string[]> {
  return page.evaluate(`[...document.querySelectorAll("button, select, input, textarea, nav a")].filter((element) => element.checkVisibility()).map((element) => ({ element: element.className || element.tagName, ...element.getBoundingClientRect().toJSON() })).filter(({ width, height }) => width < 44 || height < 44).map(({ element, width, height }) => element + " " + width + "x" + height)`);
}

/** What can be used on the page but sticks out of the row or the bar that it is in, where it is cut off or lies over something else. */
export function findStickingOut(page: Page): Promise<string[]> {
  return page.evaluate(`[...document.querySelectorAll("button, select, input, label")].filter((element) => element.checkVisibility()).flatMap((element) => {
    const around = element.closest(".port :is(.value, .in), body > * header");
    if (!around) return [];
    const [inner, outer] = [element, around].map((part) => part.getBoundingClientRect());
    const isInside = inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    return isInside ? [] : [(element.ariaLabel ?? element.textContent.trim()) || element.id];
  })`);
}
