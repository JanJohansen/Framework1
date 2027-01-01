import { onScopeDispose, ref, shallowRef, watch } from "vue";
import type { IncomingStream } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { withLatest, withNew, type LogLine, type NumberedLine } from "./log-lines.ts";

/** In milliseconds. How long to wait before the stream is opened again when it has ended or could not be opened. */
const openAgainAfter = 2000;

/** The log of F1, which `f1/app` sends. It is opened again after F1 was restarted, and the lines from before stay. Call it in `setup`. */
export function useLog() {
  const f1 = useF1();
  const lines = shallowRef<readonly NumberedLine[]>([]);
  const isLoaded = ref(false);
  /** Whether F1 keeps one. `undefined` until it is known. */
  const hasLog = ref<boolean>();
  const problem = ref("");
  let stream: IncomingStream | undefined;
  let isOpening = false;
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function open() {
    clearTimeout(timer);
    if (isOver || isOpening || stream || f1.connection !== "connected") return;
    isOpening = true;
    try {
      const app = (await f1.get("f1/app")) as { outputs?: Record<string, unknown> };
      hasLog.value = app.outputs?.log !== undefined;
      if (!hasLog.value) return;
      const opened = await f1.receiveStream("f1/app:outputs.log");
      stream = opened;
      let isFirst = true;
      opened.onPiece(({ data }) => {
        const received = JSON.parse(new TextDecoder().decode(data)) as readonly LogLine[];
        lines.value = (isFirst ? withLatest : withNew)(lines.value, received);
        isFirst = false;
        isLoaded.value = true;
      });
      opened.onClosed(() => {
        stream = undefined;
        openLater();
      });
      problem.value = "";
    } catch (error) {
      // Without a connection, it is opened when that is back.
      if (f1.connection !== "connected") return;
      problem.value = error instanceof Error ? error.message : String(error);
      openLater();
    } finally {
      isOpening = false;
    }
  }
  function openLater() {
    clearTimeout(timer);
    if (!isOver) timer = setTimeout(open, openAgainAfter);
  }

  watch(() => f1.connection, open, { immediate: true });
  onScopeDispose(() => {
    isOver = true;
    clearTimeout(timer);
  });
  return { lines, isLoaded, hasLog, problem };
}
