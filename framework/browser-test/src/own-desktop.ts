import { dlopen, ptr } from "bun:ffi";

/** What Windows calls the desktop. All tests share it. */
const desktopName = "f1-tests";

/**
 * Starts a program that goes on by itself. On Windows, its windows are on a desktop that nobody sees, and so are those of what it starts. Also a browser that shows no window
 * has some that are hidden, and Windows would tell Explorer and every program that listens about each of them. See
 * https://learn.microsoft.com/en-us/windows/win32/winstation/desktops. What the program writes to stderr goes in `errorFile`, except on Windows.
 */
export function startOnOwnDesktop(command: readonly string[], errorFile?: string): void {
  if (process.platform !== "win32") return void Bun.spawn([...command], { stdout: "ignore", stderr: errorFile === undefined ? "ignore" : Bun.file(errorFile) });
  const { symbols: user } = dlopen("user32.dll", { CreateDesktopW: { args: ["ptr", "ptr", "ptr", "u32", "u32", "ptr"], returns: "u64" } });
  const { symbols: kernel } = dlopen("kernel32.dll", {
    CreateProcessW: { args: ["ptr", "ptr", "ptr", "ptr", "i32", "u32", "ptr", "ptr", "ptr", "ptr"], returns: "i32" },
    CloseHandle: { args: ["u64"], returns: "i32" },
  });
  const allAccess = 0x10000000;
  const name = wide(desktopName);
  // It opens the one that is there already. This program holds on to it until it ends, and Windows removes it when nobody uses it any more.
  if (!user.CreateDesktopW(ptr(name), null, null, 0, allAccess, null)) throw new Error("Windows made no desktop for the tests");

  if (command.some((part) => part.includes('"'))) throw new Error("A part of the command has a quotation mark, which is not supported");
  const line = wide(command.map((part) => `"${part}"`).join(" "));
  // STARTUPINFOW and PROCESS_INFORMATION, as they are laid out in a 64-bit program.
  const startup = new DataView(new ArrayBuffer(104));
  startup.setUint32(0, startup.byteLength, true);
  startup.setBigUint64(16, BigInt(ptr(name)), true);
  const started = new BigUint64Array(3);
  if (!kernel.CreateProcessW(null, ptr(line), null, null, 0, 0, null, null, ptr(startup), ptr(started))) throw new Error(`${command[0]} could not be started`);
  // It runs on without them.
  for (const handle of [started[0]!, started[1]!]) kernel.CloseHandle(handle);
}

/** A text as Windows wants it, with a zero at the end. */
const wide = (text: string) => Uint16Array.from(`${text}\0`, (letter) => letter.charCodeAt(0));
