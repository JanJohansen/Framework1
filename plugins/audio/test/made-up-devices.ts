/** A microphone and a loudspeaker for a page in a browser test. They fit the made-up models, which say the letters of a text as loudness, so that a test can read what is heard. */

/** For `prepare` of the page. Instead of the microphone, somebody says "aaaa" for as long as it is open. What is played is kept, so that the test can read it. */
export const madeUpDevices = `
  window.heard = [];
  // A letter can be divided between two pieces, so they are read together.
  window.readHeard = () => {
    let text = "";
    const all = window.heard.flatMap(({ samples }) => samples), length = (window.heard[0]?.rate ?? 24000) / 1000;
    for (let place = length / 2; place < all.length; place += length) text += String.fromCharCode(Math.round(all[Math.floor(place)] * 2048));
    return text;
  };
  // The volumes, by the sample rate: audio, announcement and alarm.
  window.gains = {};
  const Gain = window.GainNode;
  window.GainNode = function (context, options) { const gain = new Gain(context, options); (window.gains[context.sampleRate] ??= []).push(gain.gain); return gain; };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...given) {
    window.heard.push({ samples: [...this.buffer.getChannelData(0)], rate: this.buffer.sampleRate, channels: this.buffer.numberOfChannels, last: this.buffer.getChannelData(this.buffer.numberOfChannels - 1)[0] });
    return start.apply(this, given);
  };
  // How much of what is said has arrived at the page. The recorder can start long after the microphone when the computer is slow.
  const Worklet = window.AudioWorkletNode;
  if (Worklet) window.AudioWorkletNode = function (context, ...given) {
    const node = new Worklet(context, ...given);
    node.port.addEventListener("message", ({ data }) => { if (data instanceof Float32Array) window.recordedSeconds += data.length / context.sampleRate; });
    return node;
  };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    window.microphones = (window.microphones ?? 0) + 1;
    const context = new AudioContext({ sampleRate: 48000 });
    window.recordedSeconds = 0;
    const source = new ConstantSourceNode(context, { offset: ${("a".charCodeAt(0) * 16) / 32768} });
    const out = context.createMediaStreamDestination();
    source.connect(out); source.start(); await context.resume();
    const [track] = out.stream.getTracks(), stop = track.stop.bind(track);
    track.stop = () => { window.microphones--; stop(); void context.close(); };
    return out.stream;
  };`;

/** Until the page has played this text. What it has played until then is forgotten. */
export async function untilPlayed(page: { waitUntil(what: string, condition: string): Promise<void>; evaluate(script: string): Promise<unknown> }, text: string): Promise<void> {
  await page.waitUntil(`"${text}" to be heard`, `window.readHeard().includes(${JSON.stringify(text)})`);
  await page.evaluate("window.heard = []");
}
