/** In bytes. More than any picture of a camera, so that a mistake cannot fill the memory. */
const largestPicture = 32 * 1024 * 1024;
const endOfHeaders = "\r\n\r\n";

/**
 * The pictures in an answer that never ends, where each comes after a line that divides them and a few headers (`multipart/x-mixed-replace`). Most cameras tell the length of
 * each. Without it, a picture has ended when the next one begins.
 */
export async function* picturesIn(answer: Response): AsyncGenerator<Uint8Array> {
  const type = answer.headers.get("Content-Type") ?? "";
  // Some have the two dashes in the name already, and others do not.
  const divider = /^multipart\/.*boundary="?-*([^";]+)/i.exec(type)?.[1];
  if (divider === undefined || !answer.body) throw new Error("Home Assistant did not answer with pictures");
  let unread: Buffer = Buffer.alloc(0);
  const pieces = answer.body[Symbol.asyncIterator]();

  /** Reads on until `find` has found a place in what has not been used, which it is then divided at. */
  async function until(find: () => number): Promise<Buffer | undefined> {
    for (;;) {
      const place = find();
      if (place >= 0) {
        const before = unread.subarray(0, place);
        unread = unread.subarray(place);
        return before;
      }
      if (unread.length > largestPicture) throw new Error("The camera sends a picture that is too large");
      const { value, done } = await pieces.next();
      if (done) return undefined;
      unread = Buffer.concat([unread, value]);
    }
  }

  try {
    for (;;) {
      const headers = await until(() => unread.indexOf(endOfHeaders));
      if (!headers) return;
      unread = unread.subarray(endOfHeaders.length);
      const text = headers.toString("latin1");
      if (!/^content-type:\s*image\/jpe?g/im.test(text)) throw new Error("The camera does not send its pictures as JPEG");
      const length = /^content-length:\s*(\d+)/im.exec(text)?.[1];
      const picture = await until(() => (length === undefined ? unread.indexOf(`\r\n--${divider}`) : unread.length >= Number(length) ? Number(length) : -1));
      if (!picture) return;
      if (picture.length > 0) yield new Uint8Array(picture);
    }
  } finally {
    await pieces.return?.();
  }
}
