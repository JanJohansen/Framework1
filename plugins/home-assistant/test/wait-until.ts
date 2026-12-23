/** Waits for something that another program causes. A test that waits in vain fails when its time is up. */
export async function waitUntil(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}
