import { defineType, pluginConfiguration, type Client } from "@f1/sdk";

/** Where Home Assistant is and how to get in. */
export interface Settings {
  readonly address: string;
  readonly token: string;
  /** Whether the plugin may ask cameras for their video. */
  readonly showsVideo: boolean;
}

const connectionType = defineType({
  name: "home-assistant.connection@1",
  isSystem: true,
  description: "How F1 gets in to Home Assistant",
  config: {
    address: { valueType: "string@1", name: "Address", description: "Where Home Assistant is, such as http://homeassistant.local:8123" },
    token: { valueType: "string@1", name: "Token", description: "A long-lived access token, which is made in the profile of a user in Home Assistant", secret: true },
    showsVideo: { valueType: "boolean@1", default: false, name: "Show video", description: "Gives each camera an output with its video. A camera is asked for it only while somebody looks. Everybody who can use F1 can then see it" },
  },
});

/** Announces the object that an administrator sets the settings on. `onSettings` is called once when F1 has told them, and each time they have changed. */
export function followSettings(f1: Client, onSettings: (configured: Partial<Settings>) => void): void {
  f1.announce("connection", { type: [connectionType, pluginConfiguration], name: "Connection to Home Assistant", onConfig: onSettings });
}

/** Checks what has been configured, and says which setting is missing. */
export function readSettings(configured: Partial<Settings>): Settings {
  const [address, token] = [configured.address?.trim(), configured.token?.trim()];
  if (address && token) return { address, token, showsVideo: configured.showsVideo ?? false };
  const missing = [!address && "address", !token && "token"].filter(Boolean);
  throw new Error(`The ${missing.join(" and the ")} of Home Assistant ${missing.length > 1 ? "are" : "is"} missing. Set it in Admin, under Configuration`);
}
