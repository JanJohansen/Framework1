/** Builds the page with each set of controls, and shows what it weighs and how many lines we write ourselves. */
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";

for (const kit of ["own", "reka"]) {
  const folder = `dist-${kit}`;
  Bun.spawnSync(["bunx", "vite", "build", "--outDir", folder, "--logLevel", "error"], { env: { ...process.env, KIT: kit }, stdout: "inherit", stderr: "inherit" });
  const weigh = (ending: string) => {
    const files = readdirSync(folder).filter((name) => name.endsWith(ending)).map((name) => readFileSync(`${folder}/${name}`));
    const sum = (sizes: number[]) => Math.round(sizes.reduce((total, size) => total + size, 0) / 102.4) / 10;
    return `${ending} ${sum(files.map((file) => file.length))} kB (${sum(files.map((file) => gzipSync(file).length))} kB compressed)`;
  };
  const lines = readdirSync(`src/${kit}`).reduce((total, name) => total + readFileSync(`src/${kit}/${name}`, "utf8").split("\n").length, 0);
  console.log(`${kit}: ${weigh(".js")}, ${weigh(".css")}, ${lines} lines of our own controls`);
  rmSync(folder, { recursive: true });
}
