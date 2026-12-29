/**
 * Builds what a new version of F1 needs, for the app that the first argument leads to. It is done in a process of its own, since the F1 that runs still has the old code in its memory. If something
 * is wrong, it sends the reason to F1, which shows it to the administrator, and ends with exit code 1.
 */
import { appArguments, loadApp, pluginsOf } from "./app.ts";
import { finishFiles } from "./finished-files.ts";

try {
  const given = appArguments(process.argv.slice(2));
  const app = await loadApp(given.appFile);
  const { plugins, app: finished } = await finishFiles(app, pluginsOf(app, given));
  const problems = plugins.flatMap(({ title, uiProblem }) => (uiProblem === undefined ? [] : [`${title}: ${uiProblem}`]));
  if (finished.uiProblem !== undefined) problems.push(`${finished.title}: ${finished.uiProblem}`);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  // Not needed here, but it cannot be loaded if a package is missing.
  await import("./server.ts");
  process.exit(0);
} catch (error) {
  const problem = error instanceof Error ? error.message : String(error);
  console.error(problem);
  process.send?.(problem);
  process.exitCode = 1;
  process.disconnect?.();
}
