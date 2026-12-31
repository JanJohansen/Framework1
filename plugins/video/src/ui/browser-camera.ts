import { computed, reactive, watch } from "vue";
import type { LiveObject, OutgoingStream, Subscription } from "@f1/sdk";
import { canOwnObjects, owningTab, useF1 } from "@f1/sdk/vue";
import { videoBrowser } from "../types/index.ts";
import { openCamera, problemOf, type Camera } from "./camera.ts";
import { rememberedInBrowser } from "./remembered.ts";

/** Whether the user has turned this browser on as a camera, and which of its cameras. All its tabs know it. */
export const cameraChoice = rememberedInBrowser<{ isOn: boolean; device?: string | undefined }>("camera", { isOn: false });

/**
 * `off`, `here` when this tab has the camera, and `other-tab` when another tab of the browser has it. `impossible` is for a page without HTTPS, where a browser gives no
 * camera.
 */
export type CameraState = "off" | "here" | "other-tab" | "impossible";

/** How it is with the camera in this tab, for whatever shows it. `keepBrowserCamera` is what changes it. */
export const browserCamera = reactive<{ isHere: boolean; isWatched: boolean; problem?: string | undefined }>({ isHere: false, isWatched: false });
const canHaveCamera = canOwnObjects && navigator.mediaDevices !== undefined;
export const cameraState = computed<CameraState>(() => (!canHaveCamera ? "impossible" : !cameraChoice.value.isOn ? "off" : browserCamera.isHere ? "here" : "other-tab"));

/**
 * Makes this browser an object with the video of its camera, for as long as its user has it turned on and the page is open. The camera itself is on only while somebody receives the video. Call it in
 * `setup` of something that is always on the page, once.
 */
export function keepBrowserCamera(): void {
  const f1 = useF1();
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const name = computed(() => `${me.data?.name ?? f1.name}, camera`);

  function announce(device: string | undefined) {
    const receivers = new Set<OutgoingStream>();
    let camera: Promise<Camera | undefined> | undefined;
    const tell = (problem?: string) => {
      browserCamera.problem = problem;
      browserCamera.isWatched = receivers.size > 0;
      object.patch({ outputs: { isWatched: { value: browserCamera.isWatched }, error: { value: problem === undefined ? [] : [problem] } } });
    };
    /** Whoever looks tries again by itself, and then the camera does too. */
    function giveUp(problem: string) {
      camera = undefined;
      for (const stream of [...receivers]) stream.close();
      receivers.clear();
      tell(problem);
    }
    function start() {
      const opening: Promise<Camera | undefined> = openCamera({
        device,
        onPicture: (picture) => receivers.forEach((stream) => stream.send(picture)),
        onEnd: () => giveUp("The camera has gone"),
      }).catch((error) => {
        if (camera === opening) giveUp(problemOf(error));
        return undefined;
      });
      camera = opening;
    }
    function stop() {
      // It can still be opening.
      void camera?.then((opened) => opened?.stop());
      camera = undefined;
    }
    const object = f1.announce("camera", {
      type: [videoBrowser],
      name: name.value,
      outputs: { isWatched: { value: false } },
      onStreamOutput: {
        video(stream) {
          receivers.add(stream);
          if (!camera) start();
          tell();
          stream.onClosed(() => {
            if (!receivers.delete(stream)) return;
            if (receivers.size === 0) stop();
            tell(browserCamera.problem);
          });
        },
      },
    });
    const stopNaming = watch(name, (now) => object.patch({ name: now }));
    return () => {
      stopNaming();
      stop();
      for (const stream of [...receivers]) stream.close();
      receivers.clear();
      browserCamera.isWatched = false;
      browserCamera.problem = undefined;
      object.remove();
    };
  }

  let isAsking = false;
  watch(() => cameraChoice.value.isOn, async (isOn) => {
    if (!isOn || isAsking || !canHaveCamera) return;
    isAsking = true;
    await owningTab();
    let end: (() => void) | undefined;
    watch(() => [cameraChoice.value.isOn, cameraChoice.value.device] as const, ([isOn, device]) => {
      end?.();
      end = isOn ? announce(device) : undefined;
      browserCamera.isHere = isOn;
    }, { immediate: true });
  }, { immediate: true });
}
