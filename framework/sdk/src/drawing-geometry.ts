/** Where things are. A place in the drawing is in pixels at 100 %, and a place in the window is what one sees after moving and zooming. */
export interface Place {
  readonly x: number;
  readonly y: number;
}

export interface Box extends Place {
  readonly width: number;
  readonly height: number;
}

/** Which part of the drawing is seen: how large it is, and where the place 0, 0 is in the window. */
export interface Camera extends Place {
  readonly zoom: number;
}

/** The same without the size of the window: the place in the drawing that is in the middle of it. */
export interface Seen extends Place {
  readonly zoom: number;
}

type Size = Pick<Box, "width" | "height">;

/** In pixels. What is moved or resized in a drawing goes in steps of it, and the dots show it. */
export const grid = 20;
/** The nearest line of the grid. Never -0, which is not saved as such. */
export const onGrid = (place: number): number => Math.round(place / grid) * grid + 0;

export const smallestZoom = 0.2;
export const largestZoom = 2;
/** What one press on a button does. */
export const zoomStep = 1.25;

export const toDrawing = ({ x, y, zoom }: Camera, place: Place): Place => ({ x: (place.x - x) / zoom, y: (place.y - y) / zoom });

/** Zooms in or out, and keeps what is at `fixed` in the window where it is, such as what the mouse points at. */
export function zoomed(camera: Camera, wanted: number, fixed: Place): Camera {
  const zoom = Math.min(largestZoom, Math.max(smallestZoom, wanted));
  const { x, y } = toDrawing(camera, fixed);
  return { zoom, x: fixed.x - x * zoom, y: fixed.y - y * zoom };
}

export function seenIn(camera: Camera, { width, height }: Size): Seen {
  return { ...toDrawing(camera, { x: width / 2, y: height / 2 }), zoom: camera.zoom };
}

/** The opposite of `seenIn`, as far as the zoom is one that can be chosen. */
export function cameraAt({ x, y, zoom: wanted }: Seen, { width, height }: Size): Camera {
  const zoom = Math.min(largestZoom, Math.max(smallestZoom, wanted));
  return { zoom, x: width / 2 - x * zoom, y: height / 2 - y * zoom };
}

/** Shows all of the boxes in the middle of the window, with some space around. It never makes them larger than they are. */
export function showingAll(boxes: readonly Box[], window: Size, space = 40): Camera {
  if (boxes.length === 0 || window.width === 0) return { x: 0, y: 0, zoom: 1 };
  const left = Math.min(...boxes.map(({ x }) => x));
  const top = Math.min(...boxes.map(({ y }) => y));
  const width = Math.max(...boxes.map((box) => box.x + box.width)) - left;
  const height = Math.max(...boxes.map((box) => box.y + box.height)) - top;
  const zoom = Math.max(smallestZoom, Math.min(1, (window.width - 2 * space) / width, (window.height - 2 * space) / height));
  return { zoom, x: (window.width - width * zoom) / 2 - left * zoom, y: (window.height - height * zoom) / 2 - top * zoom };
}

export function overlaps(first: Box, second: Box): boolean {
  return first.x < second.x + second.width && second.x < first.x + first.width && first.y < second.y + second.height && second.y < first.y + first.height;
}

/** The box between two corners, whichever they are. */
export function boxBetween(first: Place, second: Place): Box {
  return { x: Math.min(first.x, second.x), y: Math.min(first.y, second.y), width: Math.abs(first.x - second.x), height: Math.abs(first.y - second.y) };
}

/** The curve from an output to an input, as the `d` of an SVG path. It leaves to the right and arrives from the left, also when the input is behind. */
export function curveBetween(from: Place, to: Place): string {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const forward = to.x - from.x;
  const bend = forward > 0 ? Math.max(30, Math.min(forward / 2, 160)) : Math.min(60 + distance / 3, 220);
  return `M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
}

/** The first place where a new box covers none of the others, starting at the wanted one and going down to the right. */
export function freePlace(wanted: Place, size: Pick<Box, "width" | "height">, boxes: readonly Box[]): Place {
  let place = wanted;
  for (let tries = 0; tries < 50 && boxes.some((box) => overlaps(box, { ...place, ...size })); tries++) place = { x: place.x + 20, y: place.y + 30 };
  return place;
}
