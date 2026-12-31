import { onScopeDispose, ref, type Ref } from "vue";
import { playSound, type Playing } from "@f1/audio-sdk";
import { useF1 } from "@f1/sdk/vue";

/**
 * Plays a player only in this browser, to try it, also when it is linked to nothing. One at a time, until it is over, it is stopped, or the component is gone. Call it in `setup`.
 */
export function useListening(): { /** The ID of the player that is heard. */ readonly listeningTo: Readonly<Ref<string | undefined>>; listen(player: string): Promise<void>; stopListening(): void } {
  const f1 = useF1();
  const listeningTo = ref<string>();
  let playing: Playing | undefined;
  /** Each time has a number of its own, so that one that was stopped before it had begun is not heard. */
  let latest = 0;

  function stopListening() {
    latest++;
    playing?.stop();
    playing = undefined;
    listeningTo.value = undefined;
  }
  async function listen(player: string) {
    stopListening();
    const mine = latest;
    listeningTo.value = player;
    try {
      const stream = await f1.receiveStream(`${player}:outputs._preview`);
      if (mine !== latest) return stream.close();
      playing = playSound(stream, "audio");
      await playing.ended;
    } finally {
      // Also when other music has replaced it, whose stream would otherwise go on.
      if (mine === latest) stopListening();
    }
  }
  onScopeDispose(stopListening);
  return { listeningTo, listen, stopListening };
}
