/**
 * The icons that can be chosen for a page link, by the name that is saved. Each is drawn with lines in a square of 24 by 24. Add new ones here, and never rename one, since
 * dashboards have the names in them.
 */
export const icons = {
  home: { title: "Home", path: "M3 11.5L12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6" },
  sofa: { title: "Living room", path: "M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2" },
  bed: { title: "Bedroom", path: "M3 5v14M3 16h18M21 19v-5a3 3 0 0 0-3-3h-7v5M5.5 11.5a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0" },
  pot: { title: "Kitchen", path: "M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.5 12.5H5M19 12.5h2.5M9 7V4M12 7V4M15 7V4" },
  bath: { title: "Bathroom", path: "M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2" },
  stairs: { title: "Stairs", path: "M3 20h4.5v-4H12v-4h4.500V8H21V4" },
  door: { title: "Door", path: "M6 21V3h12v18M3 21h18M14.5 12v1" },
  window: { title: "Window", path: "M4 4h16v16H4zM12 4v16M4 12h16" },
  tree: { title: "Garden", path: "M12 21v-8M12 16l3-2.500M8 16a5 5 0 0 1-1.5-9.500a5.5 5.5 0 0 1 11 0A5 5 0 0 1 16 16z" },
  car: { title: "Car", path: "M4 17v-4l2-6h12l2 6v4zM4 13h16M6 17v2M18 17v2M7.5 15h1M15.5 15h1" },
  lamp: { title: "Lamp", path: "M9 17c0-2.5-3-3.5-3-7.500a6 6 0 0 1 12 0c0 4-3 5-3 7.500zM9.5 20h5" },
  temperature: { title: "Temperature", path: "M9.5 13.500V5.500a2.5 2.5 0 0 1 5 0v8a4.2 4.2 0 1 1-5 0zM12 9v8" },
  flame: { title: "Heating", path: "M12 21a6.5 6.5 0 0 1-6.5-6.500C5.5 10 11 8.5 10.5 3c4.5 2 8 6.5 8 11.500A6.5 6.5 0 0 1 12 21zM12 21a3 3 0 0 1-3-3c0-2 3-2.5 3-5c2 1.5 3 3 3 5a3 3 0 0 1-3 3" },
  fan: { title: "Ventilation", path: "M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2" },
  water: { title: "Water", path: "M12 3c4 4.5 6.5 7.5 6.5 11a6.5 6.5 0 0 1-13 0C5.5 10.5 8 7.5 12 3z" },
  power: { title: "Power", path: "M13 3L5 14h6l-1 7l8-11h-6z" },
  sun: { title: "Sun", path: "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M5.3 18.700l1.4-1.400M17.3 6.700l1.4-1.4" },
  cloud: { title: "Weather", path: "M7 18a4 4 0 0 1-.5-8a6 6 0 0 1 11.4 1.200A3.5 3.5 0 0 1 17.5 18z" },
  lock: { title: "Lock", path: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v1.5" },
  camera: { title: "Camera", path: "M3 7h4l2-2.500h6L17 7h4v12H3zM8.5 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0" },
  bell: { title: "Alarm", path: "M5 17c1.5-1.5 1.5-3 1.5-6.500a5.5 5.5 0 0 1 11 0c0 3.5 0 5 1.5 6.500zM10 20h4" },
  television: { title: "Television", path: "M3 5h18v12H3zM8 20.500h8" },
  music: { title: "Music", path: "M9 17.500V5l11-2v12.500M4 17.500a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15 15.500a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0" },
  chart: { title: "Graph", path: "M4 4v16h16M7.5 15l4-5l3 3L20 6.5" },
  calendar: { title: "Calendar", path: "M4 6h16v14H4zM4 10.500h16M8 3.500V8M16 3.500V8" },
  clock: { title: "Clock", path: "M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 7v5l3.5 2" },
  person: { title: "Person", path: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" },
  settings: { title: "Settings", path: "M3 7h9M16 7h5M3 17h5M12 17h9M12 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0" },
  star: { title: "Star", path: "M12 3.500l2.6 5.300l5.9.900l-4.25 4.100l1 5.800L12 16.900l-5.25 2.700l1-5.800L3.5 9.700l5.9-.900z" },
  globe: { title: "The web", path: "M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M3.5 12h17M12 3.500c5 5 5 12 0 17c-5-5-5-12 0-17" },
} as const satisfies Readonly<Record<string, { readonly title: string; readonly path: string }>>;

export type IconName = keyof typeof icons;
export const isIcon = (value: unknown): value is IconName => typeof value === "string" && Object.hasOwn(icons, value);
