/** Which file of a folder a player plays next. Each call gets the files that are there now, in the order of their names. Get one with `createPlayOrder`. */
export interface PlayOrder {
  /** Where a player begins when no file is chosen. */
  first(files: readonly string[], isShuffled: boolean): string | undefined;
  /** `isNewRound` is whether all of them have been played. `undefined` when there are none. */
  next(files: readonly string[], current: string, isShuffled: boolean): { readonly source: string; readonly isNewRound: boolean } | undefined;
  previous(files: readonly string[], current: string, isShuffled: boolean): string | undefined;
  /** Forgets what has been played, as when the user begins with another file. */
  restart(): void;
}

/** `random` gives a number from 0 up to 1. */
export function createPlayOrder(random: () => number = Math.random): PlayOrder {
  /** With shuffle, all files in the order that they are played in, until each has been played. */
  let round: string[] = [];

  function shuffled(files: readonly string[]): string[] {
    const mixed = [...files];
    for (let place = mixed.length - 1; place > 0; place--) {
      const other = Math.floor(random() * (place + 1));
      [mixed[place], mixed[other]] = [mixed[other]!, mixed[place]!];
    }
    return mixed;
  }
  /** Makes the round fit the files that are there now. New ones come somewhere after the current one. Returns the place of that, or -1. */
  function follow(files: readonly string[], current: string): number {
    if (round.length === 0) round = [...files.filter((file) => file === current), ...shuffled(files.filter((file) => file !== current))];
    const [there, known] = [new Set(files), new Set(round)];
    round = round.filter((file) => there.has(file));
    const place = round.indexOf(current);
    for (const file of files) if (!known.has(file)) round.splice(place + 1 + Math.floor(random() * (round.length - place)), 0, file);
    return place;
  }

  return {
    first(files, isShuffled) {
      round = isShuffled ? shuffled(files) : [];
      return isShuffled ? round[0] : files[0];
    },
    next(files, current, isShuffled) {
      if (files.length === 0) return undefined;
      if (!isShuffled) {
        round = [];
        const place = files.indexOf(current) + 1;
        return { source: files[place % files.length]!, isNewRound: place === files.length };
      }
      const place = follow(files, current) + 1;
      if (place < round.length) return { source: round[place]!, isNewRound: false };
      round = shuffled(files);
      // Not the same one twice in a row.
      if (round[0] === current) round.push(round.shift()!);
      return { source: round[0]!, isNewRound: true };
    },
    previous(files, current, isShuffled) {
      if (files.length === 0) return undefined;
      if (isShuffled) return round[Math.max(0, follow(files, current) - 1)];
      round = [];
      const place = files.indexOf(current);
      return files[(place > 0 ? place : files.length) - 1];
    },
    restart() {
      round = [];
    },
  };
}
