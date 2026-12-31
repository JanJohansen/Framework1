/** The type of a browser that is a camera. The page of the browser announces it, and the view lists all of them. */
import { defineType } from "@f1/sdk";

export const videoBrowser = defineType({
  name: "video.browser@1",
  names: { one: "Browser with a camera", several: "Browsers with a camera" },
  description: "A browser that its user has turned on as a camera. The camera runs only while somebody looks",
  outputs: {
    video: { portType: "stream", valueType: { type: "video@1", formats: [{ video: "mjpeg" }] }, name: "Video", description: "What the camera sees" },
    isWatched: { portType: "state", valueType: "boolean@1", name: "Watched", description: "Whether somebody looks right now" },
  },
});
