/** Where the server is, and who the plugin is there. */
export interface Settings {
  readonly address: string;
  /** The port that people connect to. One program can run several servers, and this says which one is meant. */
  readonly serverPort: number;
  readonly queryPort: number;
  /** For ServerQuery. Without it, the plugin is a guest. */
  readonly login?: { readonly name: string; readonly password: string };
}

/** Reads them from what is in `.env`. Fails with a text for the user, which never has the value of a setting in it. */
export function readSettings(environment: Readonly<Record<string, string | undefined>>): Settings {
  const read = (name: string) => environment[name]?.trim() || undefined;
  const address = read("TEAMSPEAK_ADDRESS");
  const [name, password] = [read("TEAMSPEAK_QUERY_NAME"), read("TEAMSPEAK_QUERY_PASSWORD")];
  if (!address) throw new Error("TEAMSPEAK_ADDRESS is missing in the file .env. It is the IP address or the name of the TeamSpeak server");
  if (name && !password) throw new Error("TEAMSPEAK_QUERY_PASSWORD is missing in the file .env, although there is a name");
  if (password && !name) throw new Error("TEAMSPEAK_QUERY_NAME is missing in the file .env, although there is a password");
  return {
    address,
    serverPort: portIn("TEAMSPEAK_SERVER_PORT", read("TEAMSPEAK_SERVER_PORT") ?? "9987"),
    queryPort: portIn("TEAMSPEAK_QUERY_PORT", read("TEAMSPEAK_QUERY_PORT") ?? "10011"),
    ...(name && password && { login: { name, password } }),
  };
}

function portIn(name: string, text: string): number {
  const port = Number(text);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`${name} is not a port in the file .env. It is a whole number from 1 to 65535`);
  return port;
}
