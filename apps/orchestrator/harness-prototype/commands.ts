/** The only place that starts a command of an agent, so that a fence of the operating system can be put around it here later. */
const passedOn = ["PATH", "PATHEXT", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "APPDATA", "LOCALAPPDATA", "PROGRAMFILES", "PROGRAMDATA"];
const longest = 120_000;
const most = 20_000;

/** Runs it in PowerShell in the folder, and gives what it wrote. It is ended, with all that it started, when it is interrupted or takes too long. */
export async function runCommand(command: string, folder: string, signal: AbortSignal): Promise<{ output: string; failed: boolean }> {
  signal.throwIfAborted();
  const script = `$ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n${command}\nif ($LASTEXITCODE) { exit $LASTEXITCODE }`;
  // Secrets in the environment of F1 are not passed on.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => passedOn.includes(name.toUpperCase())));
  const child = Bun.spawn(["powershell.exe", "-NoLogo", "-NoProfile", "-NonInteractive", "-OutputFormat", "Text", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { cwd: folder, env, stdin: "ignore", stdout: "pipe", stderr: "pipe", windowsHide: true });
  let ended = "";
  const end = (why: string) => {
    ended ||= why;
    Bun.spawn(["taskkill.exe", "/PID", String(child.pid), "/T", "/F"], { stdout: "ignore", stderr: "ignore", windowsHide: true });
  };
  const interrupt = () => end("It was interrupted.");
  signal.addEventListener("abort", interrupt, { once: true });
  const timer = setTimeout(() => end("It was ended after 2 minutes."), longest);
  const [out, wrong, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  clearTimeout(timer);
  signal.removeEventListener("abort", interrupt);
  const all = [out.trimEnd(), wrong.trimEnd()].filter(Boolean).join("\n");
  const shown = all.length > most ? `${all.slice(0, most / 2)}\n… ${all.length - most} characters left out …\n${all.slice(-most / 2)}` : all;
  return { output: `${shown || "(It wrote nothing.)"}\nExit code ${code}.${ended ? ` ${ended}` : ""}`, failed: code !== 0 };
}
