// PROTOTYPE. What a plugin knows about the frame: three templates with slots, and how to register.
import { defineComponent, h, inject, reactive, type Component } from "vue";

function defineTemplate(name: string) {
  return defineComponent({
    name: `Template(${name})`,
    inheritAttrs: false,
    setup(_, { slots, attrs }) {
      const implementation = inject<Component>(`f1:template:${name}`)!;
      return () => h(implementation, attrs, slots);
    },
  });
}

/** One entry in the navigation column. Slots: icon, badge. Always shown, also while the view is closed. */
export const NavigationTemplate = defineTemplate("f1.navigation@1") as any;
/** What the entry opens. Slots: left, toolbar, default, right, footer. */
export const ViewTemplate = defineTemplate("f1.view@1") as any;
/** Something in the footer that is always shown. Slot: default. */
export const StatusTemplate = defineTemplate("f1.status@1") as any;

/** An icon that is always in the top bar, and the small window it opens. Slots: icon, default, which gets `close`. */
export const ToolTemplate = defineTemplate("f1.tool@1") as any;

export interface Plugin {
  navigation?: Component;
  view?: Component;
  status?: Component;
  tool?: Component;
  /** At the bottom of the navigation column, like the settings in many programs. */
  atBottom?: boolean;
}
export const definePlugin = (plugin: Plugin) => plugin;

/** Made-up live objects, shared by all plugins on the page as the connection to F1 will be. */
export const useHome = (): any => ((globalThis as any).madeUpHome ??= makeHome());

function makeHome() {
  const lamp = (id: string, name: string, room: string, on: boolean, brightness?: number) =>
    ({ id: `home-assistant/light.${id}`, name, room, types: ["light@1", "switchable@1", ...(brightness === undefined ? [] : ["dimmable-light@1"])], owner: "home-assistant", online: true, outputs: { on, ...(brightness !== undefined && { brightness }) } });
  const sensor = (id: string, name: string, room: string, value: number, unit: string) =>
    ({ id: `home-assistant/sensor.${id}`, name, room, types: ["home-assistant.sensor@1"], owner: "home-assistant", online: true, unit, outputs: { value } });
  const home = reactive({
    objects: [
      lamp("reading_lamp", "Reading lamp", "Living room", true, 40), lamp("ceiling", "Ceiling", "Living room", false, 80), lamp("window", "Window", "Living room", true),
      lamp("worktop", "Worktop", "Kitchen", true, 100), lamp("table", "Dining table", "Kitchen", false, 60), lamp("hall", "Hall", "Hall", false), lamp("porch", "Porch", "Outside", true),
      sensor("outside", "Outside temperature", "Outside", 3.4, "°C"), sensor("power", "Power used now", "Hall", 812, "W"), sensor("humidity", "Bathroom humidity", "Bathroom", 58, "%"),
      { id: "plugin/home-assistant", name: "Home Assistant", types: ["plugin@1"], owner: "f1", online: true, outputs: {} },
      { id: "client/kitchen-tablet", name: "kitchen-tablet", types: ["client@1"], owner: "f1", online: true, outputs: { waiting: false, connections: 1 } },
      { id: "type/light@1", name: "light@1", types: ["type@1"], owner: "f1", online: true, outputs: {} },
    ] as any[],
    waiting: [{ name: "browser-7f3a", description: "Edge on Windows", code: "482 913" }, { name: "garden-sensor", description: "ESP32", code: "107 554" }],
    approved: [{ name: "browser-19c2", administrator: true, connections: 2, disabled: false }, { name: "kitchen-tablet", administrator: false, connections: 1, disabled: false }, { name: "old-phone", administrator: false, connections: 0, disabled: true }],
    /** Which plugins are disabled, by name. */
    plugins: { admin: false, explorer: false, "home-assistant": false, lamps: false, "wall-panel": false } as Record<string, boolean>,
  });
  const power = home.objects.find(({ id }) => id.endsWith("sensor.power"));
  setInterval(() => (power.outputs.value = 780 + Math.round(Math.random() * 60)), 2000);
  return home;
}
