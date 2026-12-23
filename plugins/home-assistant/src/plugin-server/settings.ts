export interface Settings {
  address: string;
  token: string;
}

/** Reads where Home Assistant is and how to get in, and says which setting is missing. */
export function readSettings(environment: Record<string, string | undefined>): Settings {
  const { HOME_ASSISTANT_ADDRESS: address, HOME_ASSISTANT_TOKEN: token } = environment;
  if (address && token) return { address, token };
  const missing = [!address && "HOME_ASSISTANT_ADDRESS", !token && "HOME_ASSISTANT_TOKEN"].filter(Boolean);
  throw new Error(`${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} missing. Set it in the file .env`);
}
