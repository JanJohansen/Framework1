/**
 * Gives what `make` gives, but lets it go on without waiting for whoever reads. When nobody reads any more, or `signal` says so, the signal that `make` got ends it.
 */
export async function* readAhead<Item>(make: (signal: AbortSignal) => AsyncIterable<Item>, signal: AbortSignal): AsyncGenerator<Item> {
  const left = new AbortController();
  const ready: Item[] = [];
  let failure: { readonly error: unknown } | undefined;
  let isFinished = false;
  let wake = () => {};
  const reading = (async () => {
    try {
      for await (const item of make(AbortSignal.any([signal, left.signal]))) {
        ready.push(item);
        wake();
      }
    } catch (error) {
      failure = { error };
    }
    isFinished = true;
    wake();
  })();
  try {
    while (true) {
      while (ready.length > 0) yield ready.shift()!;
      if (failure) throw failure.error;
      if (isFinished) return;
      await new Promise<void>((resolve) => (wake = resolve));
    }
  } finally {
    left.abort(new Error("Nothing receives the audio"));
    await reading;
  }
}
