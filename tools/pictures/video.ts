import type { OutgoingStream } from "../../framework/sdk/src/index.ts";
import { startTestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = () => startTestHome({ withVideo: true });

/** What the made-up cameras see: a hill, a house and the time. It is a program for the page, which gives a JPEG. */
const drawing = (sky: string, width: number, height: number) => `(() => {
  const canvas = document.createElement("canvas"); canvas.width = ${width}; canvas.height = ${height};
  const draw = canvas.getContext("2d");
  draw.fillStyle = "${sky}"; draw.fillRect(0, 0, ${width}, ${height});
  draw.fillStyle = "#4c7a45"; draw.beginPath(); draw.ellipse(${width / 2}, ${height}, ${width * 0.7}, ${height * 0.45}, 0, 0, 7); draw.fill();
  draw.fillStyle = "#a5543f"; draw.fillRect(${width * 0.55}, ${height * 0.35}, ${width * 0.2}, ${height * 0.3});
  draw.fillStyle = "#fff"; draw.font = "${Math.round(height / 14)}px monospace"; draw.fillText("2026-12-31 14:05:09", ${width * 0.03}, ${height * 0.1});
  return canvas.toDataURL("image/jpeg").split(",")[1];
})()`;

/** Instead of the camera of the browser. */
const madeUpCamera = `if (navigator.mediaDevices) {
  navigator.mediaDevices.enumerateDevices = async () => ["Camera of the laptop", "Camera on the shelf"].map((label, index) => ({ kind: "videoinput", deviceId: "c" + index, label }));
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 480;
    const draw = canvas.getContext("2d");
    setInterval(() => { draw.fillStyle = "#6b5b8c"; draw.fillRect(0, 0, 640, 480); draw.fillStyle = "#e8c9a8"; draw.beginPath(); draw.arc(320, 230, 90, 0, 7); draw.fill(); }, 40);
    return canvas.captureStream(25);
  };
}`;

/** Video on its own page, in a flow, on a dashboard and in the Explorer, also when it is missing, and the same on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  await page.prepare(madeUpCamera);
  await page.resize(1400, 900);
  async function announce(id: string, name: string, picture: string | undefined) {
    const data = picture === undefined ? undefined : new Uint8Array(Buffer.from((await page.evaluate(picture)) as string, "base64"));
    owner.announce(id, {
      type: ["camera@1"],
      name,
      definition: {
        outputs: {
          motion: { portType: "state", valueType: "boolean@1", name: "Motion" },
          video: { portType: "stream", valueType: { type: "video@1", formats: [{ video: "mjpeg" }] }, name: "Video", description: "What the camera sees" },
        },
      },
      outputs: { motion: { value: false } },
      onStreamOutput: {
        video(stream: OutgoingStream) {
          if (!data) throw new Error("Home Assistant gets no picture from the camera");
          const sending = setInterval(() => stream.send(data), 200);
          stream.onClosed(() => clearInterval(sending));
        },
      },
    } as never);
  }
  await announce("garden", "Garden", drawing("#8fb8de", 1280, 720));
  await announce("door", "Front door", drawing("#d8b48a", 960, 1280));
  await announce("shed", "Shed", undefined);
  const flow = (await owner.call("flow/engine:calls.create", { name: "Who is there" })) as string;
  const cameras = ["garden", "door", "shed"];
  const nodes = [
    ...cameras.map((id, index) => ({ id, x: 0, y: index * 300, object: `office/${id}` })),
    ...cameras.map((id, index) => ({ id: `see${id}`, x: 340, y: index * 300, type: "flow.video@1", settings: {} })),
    { id: "empty", x: 800, y: 0, type: "flow.video@1", settings: {} },
  ];
  const links = cameras.map((id) => ({ id: `l${id}`, from: { node: id, port: "outputs.video" }, to: { node: `see${id}`, port: "inputs.video" } }));
  await owner.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes, links } });
  await owner.call(`${flow}:calls.deploy`);
  const cards = [...cameras.map((id) => `office/${id}`), `${flow}/seegarden`].map((object, index) => ({ key: `c${index}`, x: (index % 3) * 4, y: Math.floor(index / 3) * 5, width: 4, height: 5, type: "object", object }));
  const board = (await owner.call("dashboard/dashboards:calls.create", { name: "Cameras", layout: { screen: "computer", cards } } as never)) as string;

  const pictureSeen = `[...document.querySelectorAll(".video-picture img")].some((image) => image.naturalWidth > 0)`;
  const shown: [string, string][] = [[flow, "video-flow"], [`dashboard/${board.split("/")[1]}`, "video-dashboard"], ["video", "video-page"]];
  for (const [suffix, width, height] of [["", 1400, 900], ["-phone", 390, 800]] as const) {
    await page.resize(width, height);
    for (const [path, name] of shown) {
      await page.goTo(`${home.address}/#/${path}`);
      if (path === "video") {
        await page.reload();
        if (suffix === "") {
          await page.waitFor(".quiet-text", "No browser is a camera right now");
          await takePicture("video-page-off");
          await page.click('section [aria-label="Use this browser as a camera"]');
        }
      }
      await page.waitUntil("a picture", pictureSeen);
      await page.standStill();
      await takePicture(`${name}${suffix}`);
    }
  }
  await page.resize(1400, 900);
  await page.goTo(`${home.address}/#/explorer/office/garden`);
  await page.waitFor(".object .port .stream button", "Show");
  await page.click(".object .port .stream button", "Show");
  await page.waitUntil("a picture", pictureSeen);
  await takePicture("video-explorer");
}
