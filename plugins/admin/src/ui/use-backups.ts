import { computed, ref } from "vue";
import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { readBackups, type ShownBackup } from "./backups.ts";

/**
 * The backups that there are, and what an administrator can do with them. A file goes past the protocol: the page makes up a key, gives it
 * with a call, and then uses it once as an address. Call it in `setup`.
 */
export function useBackups() {
  const f1 = useF1();
  const object = f1.subscribe("f1/backup") as Subscription<LiveObject | undefined>;
  /** Why the latest thing that was asked for was refused. */
  const failure = ref("");
  const isUploading = ref(false);

  async function carryOut(work: () => Promise<void>) {
    failure.value = "";
    try {
      await work();
    } catch (error) {
      failure.value = error instanceof Error ? error.message : String(error);
    }
  }

  /** Makes the call with a new key, and returns the address that it opens. */
  async function openAddress(call: string, given: Record<string, string> = {}): Promise<string> {
    // `randomUUID` is only there on an address that begins with https, or is on the same computer.
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    await f1.call(`f1/backup:calls.${call}`, { ...given, key });
    return `/backups/${key}`;
  }

  /** The browser saves the file itself, so it can be larger than the memory. It gets its name from F1. */
  function save(address: string) {
    const link = document.createElement("a");
    link.href = address;
    link.download = "";
    link.click();
  }

  return {
    status: computed(() => object.data && readBackups(object.data)),
    failure,
    isUploading,
    download: ({ name }: ShownBackup) => carryOut(async () => save(await openAddress("prepareDownload", { backup: name }))),
    /** Downloads a copy of the current data. */
    downloadCopy: (part: ShownBackup["part"]) => carryOut(async () => save(await openAddress("prepareCopy", { part }))),
    upload: (file: File) =>
      carryOut(async () => {
        isUploading.value = true;
        try {
          const answer = await fetch(`${await openAddress("prepareUpload")}?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
          if (!answer.ok) throw new Error(await answer.text());
        } finally {
          isUploading.value = false;
        }
      }),
    restore: ({ name }: ShownBackup) => carryOut(async () => void (await f1.call("f1/backup:calls.restore", { backup: name }))),
  };
}
