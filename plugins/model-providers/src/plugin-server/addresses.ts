/**
 * The address that is used for the one that is set. `localhost` stands for two, `127.0.0.1` and `::1`. Bun connects to both and cuts the one that it does not need. On Windows, a
 * Python server such as that of Unsloth then accepts nothing more, and ends itself. A program that only has `::1` needs that as its address.
 */
export const oneAddress = (given: string): string => given.trim().replace(/\/+$/, "").replace(/^(https?:\/\/)localhost(?=[:/]|$)/i, "$1127.0.0.1");

/** Fails when nothing can be asked there. */
export function readAddress(given: string): string {
  const address = oneAddress(given);
  if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) throw new Error("The address begins with http:// or https://, such as http://127.0.0.1:8888/v1");
  return address;
}

const usualPorts: Readonly<Record<string, string>> = { 8888: "Unsloth", 1234: "LM Studio", 11434: "Ollama" };

/** What the model provider at an address is called until somebody names it. */
export function usualName(address: string): string {
  const { port, hostname } = new URL(address);
  return usualPorts[port] ?? hostname;
}
