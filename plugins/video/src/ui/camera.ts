/** The camera of this browser. It is on from `openCamera` until `stop`. */
export interface Camera {
  stop(): void;
}

/** In pixels. More would only cost time and network, since a picture is seldom shown larger. */
const widest = 960;
/** In milliseconds, between the beginnings of two pictures. */
const pictureEvery = 100;
const quality = 0.75;

/**
 * Turns on the camera, and gives a JPEG about ten times a second. The next picture is taken only when the one before is made, so a slow computer gives fewer. `onEnd` is called when the camera
 * goes away by itself, such as when it is unplugged. Fails when the user or the browser refuses.
 */
export async function openCamera({ device, onPicture, onEnd }: { device?: string | undefined; onPicture(picture: Uint8Array): void; onEnd(): void }): Promise<Camera> {
  const wanted: MediaTrackConstraints = { width: { ideal: widest }, ...(device && { deviceId: { ideal: device } }) };
  const media = await navigator.mediaDevices.getUserMedia({ video: wanted });
  const [track] = media.getVideoTracks();
  const video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true, srcObject: media });
  const canvas = document.createElement("canvas");
  const drawing = canvas.getContext("2d")!;
  let isStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    isStopped = true;
    clearTimeout(timer);
    for (const each of media.getTracks()) each.stop();
    video.srcObject = null;
  }
  async function take() {
    const began = performance.now();
    if (video.videoWidth > 0) {
      const scale = Math.min(1, widest / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      drawing.drawImage(video, 0, 0, canvas.width, canvas.height);
      const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      const data = picture && new Uint8Array(await picture.arrayBuffer());
      if (data && !isStopped) onPicture(data);
    }
    if (!isStopped) timer = setTimeout(take, Math.max(0, pictureEvery - (performance.now() - began)));
  }

  track?.addEventListener("ended", () => {
    if (isStopped) return;
    stop();
    onEnd();
  });
  try {
    await video.play();
  } catch (error) {
    stop();
    throw error;
  }
  void take();
  return { stop };
}

/** The cameras to choose among. A browser tells their names only after its user has allowed a camera. */
export async function cameras(): Promise<{ id: string; name: string }[]> {
  const devices = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
  return devices.filter(({ kind, deviceId }) => kind === "videoinput" && deviceId !== "").map(({ deviceId, label }, place) => ({ id: deviceId, name: label || `Camera ${place + 1}` }));
}

/** What went wrong with the camera, in words that say what can be done. */
export function problemOf(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "The browser does not allow the camera. Allow it for this page in the settings of the browser";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found";
  if (name === "NotReadableError") return "Another program uses the camera";
  return error instanceof Error ? error.message : String(error);
}
