import { inWords } from "./port-names.ts";
import type { DeviceEntry } from "./registry.ts";

/** What the device is, such as "Signify LCA001, software 1.122.2, through Hue". `undefined` when Home Assistant knows none of it. */
export function descriptionOf({ manufacturer, model, sw_version }: DeviceEntry, integrations: readonly string[]): string | undefined {
  // Some makers put their name in the model too.
  const namesMaker = manufacturer && model?.toLowerCase().startsWith(`${manufacturer.toLowerCase()} `);
  const parts = [namesMaker ? model : [manufacturer, model].filter(Boolean).join(" ")];
  if (sw_version) parts.push(`software ${sw_version}`);
  if (integrations.length > 0) parts.push(`through ${[...new Set(integrations.map(nameOfIntegration))].join(" and ")}`);
  const text = parts.filter(Boolean).join(", ");
  return text === "" ? undefined : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Integrations whose name is not simply their ID in words. Home Assistant does not give the name together with the device. */
const integrationNames: Record<string, string> = {
  cast: "Google Cast",
  denonavr: "Denon AVR",
  dlna_dmr: "DLNA",
  esphome: "ESPHome",
  google_translate: "Google Translate",
  hacs: "HACS",
  hassio: "Home Assistant",
  heos: "HEOS",
  homekit_controller: "HomeKit",
  met: "Met.no",
  mobile_app: "the Home Assistant app",
  mqtt: "MQTT",
  sabnzbd: "SABnzbd",
  smartthings: "SmartThings",
  smlight: "SMLIGHT",
  tplink: "TP-Link",
  unifi: "UniFi",
  upnp: "UPnP",
  upnp_host: "UPnP",
  webostv: "LG webOS",
  xiaomi_ble: "Xiaomi Bluetooth",
  zha: "Zigbee (ZHA)",
  zwave_js: "Z-Wave",
};

function nameOfIntegration(integration: string): string {
  return integrationNames[integration] ?? inWords(integration);
}
