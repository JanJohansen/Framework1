import { expect, test } from "bun:test";
import { moveFolder } from "../build/move-folder.ts";

/** Stands in for the move of the system, which fails with each of the codes before it succeeds. */
function failingMove(...codes: string[]) {
  const moves: string[] = [];
  const move = async (from: string, to: string) => {
    moves.push(`${from} to ${to}`);
    const code = codes.shift();
    if (code) throw Object.assign(new Error(`${code}: refused`), { code });
  };
  return { move, moves };
}

test("a folder that another program is looking at is moved as soon as that is possible", async () => {
  const { move, moves } = failingMove("EPERM", "EBUSY", "EACCES");
  await moveFolder("unfinished", "finished", { move, longest: 1000 });
  expect(moves).toEqual(Array(4).fill("unfinished to finished"));
});

test("a folder that can never be moved is given up after a while, with the reason", async () => {
  const { move } = failingMove(...Array(1000).fill("EPERM"));
  await expect(moveFolder("unfinished", "finished", { move, longest: 60 })).rejects.toThrow("EPERM");
});

test("waiting does not help against other errors", async () => {
  const { move, moves } = failingMove("ENOENT");
  await expect(moveFolder("unfinished", "finished", { move, longest: 1000 })).rejects.toThrow("ENOENT");
  expect(moves).toHaveLength(1);
});
