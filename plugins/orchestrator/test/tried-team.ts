import type { Client, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { until } from "@f1/orchestrator-sdk/testing";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startOrchestrator } from "../src/plugin-server/orchestrator.ts";
import { startMadeUpHarness, type MadeUpHarness } from "./made-up-harness.ts";
import { makePracticeRepo, type PracticeRepo } from "./practice-repo.ts";

/** A team in a practice repo, whose agents do what the test says. */
export interface TriedTeam {
  readonly hub: TestHub;
  readonly repo: PracticeRepo;
  readonly harness: MadeUpHarness;
  readonly administrator: Client;
  readonly project: string;
  readonly team: string;
  /** The keys of its members, such as `member-1`, in the order of its places. */
  readonly keys: readonly string[];
  call(address: string, given?: Record<string, unknown>): Promise<unknown>;
  outputs(id: string): Promise<Record<string, any>>;
  untilOutput(id: string, name: string, value: unknown): Promise<void>;
  /** Until an agent has been given its `count`-th session, and gives how it was started. */
  session(key: string, count?: number): Promise<Record<string, any>>;
  /** The agent uses `report` and stops, as a model does. */
  report(key: string, outcome: string, result?: string): Promise<{ text: string; failed?: boolean }>;
  /** The keys of the questions that are open, such as `task-1-approval`. */
  questions(): Promise<string[]>;
  answer(question: string, choice: string, comment?: string): Promise<unknown>;
  /** Before a test looks at what has not happened. */
  settle(): Promise<void>;
  /** Starts the plugin server of the orchestrator again, as after a restart. */
  restart(): Promise<void>;
  stop(): Promise<void>;
}

/** `plan` is the place of the usual plan: 0 is the whole team, and 1 a single developer. */
export async function tryTeam({ plan, settings }: { plan: 0 | 1; settings?: Record<string, unknown> }): Promise<TriedTeam> {
  const [hub, repo, files] = await Promise.all([startTestHub({ plugins: ["orchestrator", "made-up"], times: { offlineAfter: 10 } }), makePracticeRepo(), mkdtemp(`${tmpdir()}/f1-team-`).then((path) => realpath(path))]);
  if (settings) await hub.configure("orchestrator/settings", settings);
  const harnessClient = await hub.connect("made-up");
  const harness = startMadeUpHarness(harnessClient);
  let client: Client;
  let end: () => void;
  const start = async () => {
    client = await hub.connect("orchestrator");
    end = await startOrchestrator(client, { filesFolder: files, url: hub.url });
  };
  await start();
  const administrator = await hub.connectAdministrator();
  const call = (address: string, given?: Record<string, unknown>) => administrator.call(address, given);
  const outputs = async (id: string) => Object.fromEntries(Object.entries(((await administrator.get(id)) as LiveObject).outputs).map(([name, output]) => [name, output.value]));
  const [project, plans] = (await Promise.all([call("orchestrator/projects:calls.create", { name: "Practice", folder: repo.folder }), call("orchestrator/team-definitions:calls.makeUsual", { harness: "made-up", models: [] })])) as [string, string[]];
  const team = (await call("orchestrator/teams:calls.create", { name: "Team 1", definition: plans[plan], project })) as string;
  const keys = ((await outputs(team)).members as { id: string }[]).map(({ id }) => id.split("/")[1]!);
  await until(() => keys.every((key) => harness.keys().includes(key)));
  const tried: TriedTeam = {
    hub, repo, harness, administrator, project, team, keys, call, outputs,
    untilOutput: (id, name, value) => until(async () => Bun.deepEquals((await outputs(id))[name], value)),
    async session(key, count = 1) {
      const its = () => harness.given("startSession").filter((given) => given.key === key);
      await until(() => its().length >= count);
      return its()[count - 1]!;
    },
    async report(key, outcome, result = "It is as it should be") {
      const answer = await harness.use(key, "report", { outcome, result });
      if (!answer.failed) harness.set(key, { status: "free" });
      return answer;
    },
    questions: async () => Object.keys(await administrator.get({ type: "orchestrator.question@1", online: true })).map((id) => id.replace("orchestrator/question-", "")),
    async answer(question, choice, comment) {
      await until(async () => (await tried.questions()).includes(question));
      return call(`orchestrator/question-${question}:calls.answer`, { choice, ...(comment !== undefined && { comment }) });
    },
    async settle() {
      for (let round = 0; round < 3; round++) for (const each of [client, harnessClient, administrator]) await each.get("orchestrator/teams");
      // Git runs beside F1. A slow computer cannot make a test fail with this, since it is only used to see that nothing more happens.
      await Bun.sleep(30);
    },
    async restart() {
      end();
      client.close();
      await until(async () => !(await administrator.get(`${team}:online`)));
      await start();
    },
    async stop() {
      end();
      await hub.stop();
      await Promise.all([repo.remove(), rm(files, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 })]);
    },
  };
  return tried;
}
