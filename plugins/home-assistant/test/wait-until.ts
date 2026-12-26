/** Waits for something that another program causes. A test that waits in vain fails when its time is up. */
export async function waitUntil(condition: () => boolean | Promise<boolean>): Promise<void> {
  while (!(await condition())) await Bun.sleep(1);
}
