import { F1Error, nameFrom, type Client, type IncomingStream, type LiveObject, type OutgoingStream } from "@f1/sdk";
import { globalPushToTalk, recordedFormat } from "../types/index.ts";
import type { Browsers } from "./browsers.ts";
import type { MakeId } from "./ids.ts";
import { createPassing } from "./passing.ts";

/** The routers for push to talk. Get them from `startRouters`. */
export interface Routers {
  /** Returns the ID of the new router. */
  make(name: string): string;
  stop(): void;
}

/** Who is talking. */
interface Talk {
  readonly device: string;
  /** Missing until the browser has begun to send. */
  stream?: IncomingStream;
}

export function startRouters(f1: Client, browsers: Browsers, makeId: MakeId, saved: ReadonlyMap<string, LiveObject>): Routers {
  const endings = new Set<() => void>();

  /** `lastDevice` is the one that talked last, which a reply goes to. */
  function start(id: string, name: string, lastDevice: string) {
    let device = lastDevice;
    let deviceName = device;
    let talk: Talk | undefined;
    const receivers = new Set<OutgoingStream>();
    const nobody = "Nobody has talked yet, so there is nowhere to play the reply";
    const tellProblems = (texts: readonly string[]) => object.patch({ outputs: { error: { value: [...texts] } } });
    const reply = createPassing({
      f1,
      targets: () => (device === "" ? [] : [browsers.find(device, deviceName)]),
      playing(isReplying) {
        object.patch({ outputs: { isReplying: { value: isReplying } } });
        if (isReplying && device === "") tellProblems([nobody]);
      },
      problems: (texts) => tellProblems([...texts.values()]),
    });

    /** Whoever hears it is told that nothing more belongs to it. */
    function release(ended: Talk) {
      if (talk !== ended) return;
      talk = undefined;
      ended.stream?.close();
      for (const receiver of receivers) receiver.send(new Uint8Array(), { isEnd: true });
      object.patch({ outputs: { isActive: { value: false } } });
    }

    const object = f1.announce(id, {
      type: [globalPushToTalk],
      name,
      persist: true,
      outputs: { isActive: { value: false }, isReplying: { value: false }, device: { value: device } },
      onStreamInput: { reply: (stream) => reply.receive(stream, "announcement") },
      onStreamOutput: {
        microphone(stream) {
          receivers.add(stream);
          stream.onClosed(() => receivers.delete(stream));
        },
      },
      onCall: {
        async start({ device: wanted }, { from }) {
          // Otherwise anybody could turn on the microphone of somebody else.
          if (!wanted.startsWith(`${from}/`)) throw new F1Error("not-allowed", "A browser can only talk with its own microphone");
          const { name: wantedName, isOnline } = browsers.find(wanted, wanted);
          if (!isOnline) throw new F1Error("not-found", `There is no browser "${wanted}" that is connected and has audio`);
          if (talk && talk.device !== wanted) throw new F1Error("busy", `${deviceName} is talking`);
          if (talk) release(talk);
          // Before anything is waited for, so that nobody else gets it meanwhile.
          const mine: Talk = (talk = { device: wanted });
          device = wanted;
          deviceName = wantedName;
          object.patch({ outputs: { isActive: { value: true }, device: { value: device }, error: { value: [] } } });
          try {
            const stream = await f1.receiveStream(`${wanted}:outputs._routedMicrophone`, [{ ...recordedFormat, router: `${f1.name}/${id}` }]);
            if (talk !== mine) return stream.close();
            mine.stream = stream;
            stream.onPiece(({ data, isEnd }) => {
              if (talk !== mine) return;
              if (data.length > 0) for (const receiver of receivers) receiver.send(data);
              if (isEnd) release(mine);
            });
            // Also when the browser has gone without letting go of the button.
            stream.onClosed(() => release(mine));
          } catch (error) {
            release(mine);
            throw error;
          }
        },
        stop(_, { from }) {
          if (talk?.device.startsWith(`${from}/`)) release(talk);
        },
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "It") });
        },
        remove() {
          end();
          makeId.free(id);
          object.remove();
        },
      },
    });
    let isOver = false;
    function end() {
      isOver = true;
      if (talk) release(talk);
      reply.stop();
      endings.delete(end);
    }
    endings.add(end);
    browsers.onChange(() => !isOver && reply.update());
  }

  for (const [id, object] of saved) start(id, object.name ?? id, (object.outputs.device?.value as string | undefined) ?? "");

  return {
    make(given) {
      const name = nameFrom(given, "It");
      const id = makeId("push-to-talk", name);
      start(id, name, "");
      return `${f1.name}/${id}`;
    },
    stop: () => [...endings].forEach((end) => end()),
  };
}
