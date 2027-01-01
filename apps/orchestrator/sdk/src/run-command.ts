/** Passed on to commands. All else in the environment can be a secret of F1 or of the user. */
const passedOn = ["PATH", "PATHEXT", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "PROGRAMFILES", "PROGRAMDATA", "HOME", "LANG"];
/** In minutes. */
const longest = 2;
/** How many characters the model gets of what a command writes. */
const most = 20_000;
const isWindows = process.platform === "win32";

/** What is running now, which must not be left behind when the program ends. */
const running = new Set<Bun.Subprocess>();

/**
 * The only place that starts a command of an agent or of a project, so that a fence of the operating system can be put around it here later. Runs it in the folder, in PowerShell on Windows, and gives
 * what it wrote. It is ended, with all that it started, when it is interrupted or takes longer than `minutes`.
 */
export async function runCommand(command: string, folder: string, signal: AbortSignal, minutes = longest): Promise<{ output: string; failed: boolean }> {
  signal.throwIfAborted();
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => passedOn.includes(name.toUpperCase())));
  const child = Bun.spawn(inShell(command), { cwd: folder, env, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true, detached: !isWindows });
  running.add(child);
  let ended = "";
  const end = (why: string) => {
    ended ||= why;
    void endTree(child);
  };
  const interrupt = () => end("It was interrupted.");
  signal.addEventListener("abort", interrupt, { once: true });
  const timer = setTimeout(() => end(`It was ended after ${minutes} minutes.`), minutes * 60_000);
  try {
    const [out, wrong, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    const all = [out.trimEnd(), wrong.trimEnd()].filter(Boolean).join("\n");
    const shown = all.length > most ? `${all.slice(0, most / 2)}\n… ${all.length - most} characters left out …\n${all.slice(-most / 2)}` : all;
    return { output: `${shown || "(It wrote nothing.)"}\nExit code ${code}.${ended ? ` ${ended}` : ""}`, failed: code !== 0 };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", interrupt);
    running.delete(child);
  }
}

/** Ends all that is running, before the program itself ends. */
export async function endCommands(): Promise<void> {
  await Promise.all([...running].map(endTree));
}

function inShell(command: string): string[] {
  if (!isWindows) return ["/bin/sh", "-c", command];
  const script = `$ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n${command}\nif ($LASTEXITCODE) { exit $LASTEXITCODE }`;
  return ["powershell.exe", "-NoLogo", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")];
}

/** Also what the command has started itself. */
async function endTree(child: Bun.Subprocess): Promise<void> {
  if (isWindows) await Bun.spawn(["taskkill.exe", "/PID", String(child.pid), "/T", "/F"], { stdout: "ignore", stderr: "ignore", windowsHide: true }).exited;
  else {
    // It leads a process group of its own, since it is started with `detached`. Without that, what it has started goes on, and keeps its output open.
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // All of it has ended already.
    }
  }
}
