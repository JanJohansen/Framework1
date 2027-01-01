import { defineType, pluginConfiguration, type Client } from "@f1/sdk";

/** Where the server is, and who the plugin is there. */
export interface Settings {
  readonly address: string;
  /** The port that people connect to. One program can run several servers, and this says which one is meant. */
  readonly serverPort: number;
  readonly queryPort: number;
  /** For ServerQuery. Without it, the plugin is a guest. */
  readonly login?: { readonly name: string; readonly password: string };
}

/** The settings as an administrator has set them, one field for each. */
export interface Configured {
  readonly address?: string;
  readonly serverPort?: number;
  readonly queryPort?: number;
  readonly queryName?: string;
  readonly queryPassword?: string;
}

const port = { type: "number@1", min: 1, max: 65535 } as const;
const connectionType = defineType({
  name: "teamspeak.connection@1",
  isSystem: true,
  description: "Connection settings for a TeamSpeak 3 server",
  config: {
    address: { valueType: "string@1", name: "Address", description: "The IP address or the name of the server, without a port" },
    serverPort: { valueType: port, name: "Server port", description: "The port that people connect to", default: 9987 },
    queryPort: { valueType: port, name: "Query port", description: "The port of ServerQuery, without encryption", default: 10011 },
    queryName: { valueType: "string@1", name: "Query name", description: "The name of a login for ServerQuery. Without a login, F1 is a guest" },
    queryPassword: { valueType: "string@1", name: "Query password", description: "The password of that login", secret: true },
  },
});

/** Announces the object that an administrator sets the settings on. `onSettings` is called once when F1 has told them, and each time they have changed. */
export function followSettings(f1: Client, onSettings: (configured: Configured) => void): void {
  f1.announce("connection", { type: [connectionType, pluginConfiguration], name: "Connection to TeamSpeak", onConfig: onSettings });
}

/** Checks what has been configured. Fails with a text for the user, which never has the value of a setting in it. */
export function readSettings({ address: givenAddress, serverPort = 9987, queryPort = 10011, queryName, queryPassword }: Configured): Settings {
  const [address, name, password] = [givenAddress, queryName, queryPassword].map((text) => text?.trim() || undefined);
  const whereToSet = "Set it in Admin, under Configuration";
  if (!address) throw new Error(`The address of the TeamSpeak server is missing. ${whereToSet}`);
  if (name && !password) throw new Error(`The query password is missing, although there is a query name. ${whereToSet}`);
  if (password && !name) throw new Error(`The query name is missing, although there is a query password. ${whereToSet}`);
  for (const [title, port] of [["server port", serverPort], ["query port", queryPort]] as const) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`The ${title} is not a port. It is a whole number from 1 to 65535`);
  }
  return { address, serverPort, queryPort, ...(name && password && { login: { name, password } }) };
}
