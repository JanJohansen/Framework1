# Video design

How F1 shows video: what is in a video stream, the picture on a page, a node in flows, and where video comes from. The owner asked for it 2026-12-31, "support for video, flow node, and video streams", and left the details to the assistant. **All of it is suggested until the owner has reviewed it.** It builds on [streams](protocol.md#streams), which carry anything already.

## What is in a video stream

An output or input has the value type `video@1`, with the `formats` that are offered. There are two:

| Format | Each piece is | For |
| --- | --- | --- |
| `{ video: "mjpeg" }` | One whole picture, as a JPEG | What is simple and works everywhere: any browser, also without HTTPS, and a small device. No sound. It needs the most of the network |
| `{ video: "fmp4" }` | A part of a fragmented MP4. The *start data* is its beginning, which says how it is compressed | Smooth video from cameras, with sound, in H.264 or H.265 |

- **F1 converts nothing,** as before, so no program such as ffmpeg is needed. Who needs another format asks for it, and it is there if the source offers it.
- **A picture that is late is worth nothing.** When a receiver is slow, the hub drops pieces until the next that it can start with. In `mjpeg`, that is any piece.
- **The codec is not a part of the format,** since a camera says it only when it has begun. The browser reads it in the start data.

## The picture on a page

`VideoPicture` of `@f1/sdk/vue` shows a video output anywhere:

```vue
<VideoPicture address="video/browser/anna:outputs.video" label="Anna's camera" />
```

- **It receives only while it is seen.** A page in the background, or a picture that has been scrolled away, ends the stream, and the camera can then rest.
- **It asks for `fmp4` first** when the browser can play it, and otherwise for `mjpeg`. If the browser does not know the codec, it changes to `mjpeg`.
- **It says how it is:** a progress indicator until the first picture, and in words what is wrong. It tries again by itself. When no picture has come for 5 seconds, it says so, so that a picture that stands still is not taken for a live one.
- **Sound is off** until somebody turns it on, since browsers demand it.

## Where it is seen

- **The node Video** in flows, in the category Display. It has one input, and shows what is linked to it. It reads the source itself, as Graph does, so the camera runs only while somebody looks at the node, and not because the flow runs. It can be a card on a dashboard like other nodes.
- **A card** of an object with a video output shows the picture below its ports.
- **The Explorer** shows it at the output when somebody presses Show.

## Where it comes from

### This browser

The plugin `video` makes a browser a camera when its user has turned that on, as Speech does with the microphone. It is an object, such as `browser-…/camera`, of the type `video.browser@1`, with an output `video` in `mjpeg`, about ten pictures a second. The page Video turns it on, and shows all browsers that are cameras.

- **The camera is on only while somebody receives,** and the top bar then shows it.
- **It needs HTTPS,** or the computer that F1 runs on, as the microphone does.
- **All tabs of a browser are one client,** and only one tab may own its objects. Speech and Video therefore share one lock, `owningTab` of `@f1/sdk/vue`.

### Cameras in Home Assistant

A device with a camera gets an output for its video, such as those from Reolink.

- **It is off until an administrator turns on Show video** in the settings of the plugin, since it is a new thing for F1 to do in the home. Nothing is asked of a camera before that.
- **Each camera of a device has its own output,** such as `camera-garden_fluent-video`. A Reolink camera often has one with less detail, "Fluent", and one with more, "Clear".
- **`mjpeg`** comes from `/api/camera_proxy_stream/`, and **`fmp4`** from the HLS that Home Assistant makes, which the plugin asks for with the command `camera/stream`. It reads the playlist again and again, and fetches each part as soon as it is there. [What Home Assistant does](../research/home-assistant.md#video) is read in its code, and not tried on a real camera.
- **The picture is some seconds behind** with `fmp4`, since Home Assistant makes parts of about a second. How much is to be measured on the real cameras.
- **The stream ends when a part has been missed or the camera restarts,** and the picture then asks for it again.
- **The plugin fetches it, and not the browser,** so that no token of Home Assistant leaves the server.
- **It ends when nobody looks.** Home Assistant itself goes on for about half a minute before it leaves the camera.
- **Everybody who can use F1 can see the cameras** then, since F1 has no rules yet for who sees what.

## Not now

Recording, two-way sound, turning a camera, motion found by F1 itself, a still picture as a value, and WebRTC, which is faster but goes around the hub.
