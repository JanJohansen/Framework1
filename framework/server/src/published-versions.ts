import type { Versions } from "@f1/core";

/** Where the image and the source code of an app are at GitHub. Anybody must be able to read both. */
export interface PublishedAt {
  /** Such as `janjohansen/framework1`. */
  readonly image: string;
  /** Such as `JanJohansen/Framework1`. */
  readonly repo: string;
}
/** What a registry calls the types of manifests: a list with one image for each type of computer, and an image. */
const manifestTypes = ["application/vnd.oci.image.index.v1+json", "application/vnd.docker.distribution.manifest.list.v2+json", "application/vnd.oci.image.manifest.v1+json", "application/vnd.docker.distribution.manifest.v2+json"];
/** Where the image says which commit it was made from. */
const commitLabel = "org.opencontainers.image.revision";
/** How many changes are told about. */
const mostNews = 30;
/** In milliseconds. How long one answer can take. */
const answerLimit = 15_000;

export interface PublishedVersionsOptions extends PublishedAt {
  /** The commit that the F1 that runs was made from. */
  running: string;
  registry?: string;
  api?: string;
  /** In milliseconds. GitHub allows 60 questions about commits in an hour, and those are only asked when there is another image. */
  lookEvery?: number;
}

/**
 * The versions of F1 that GitHub has made an image of, each of which is a commit. It looks from when `onChange` is called and until that is
 * ended. The other functions answer at once with what was seen last, so that F1 never waits for the internet, and starts without it.
 */
export function publishedVersions({ running, image, repo, registry = "https://ghcr.io", api = "https://api.github.com", lookEvery = 5 * 60_000 }: PublishedVersionsOptions): Versions {
  let latest = running;
  let news: string[] = [];
  let problem: string | undefined;
  /** Which image `latest` and `news` are about. */
  let seenImage: string | undefined;

  /** Finds the latest image, and what is new in it when it is another than before. */
  async function look() {
    const { token } = await contentOf(ask(`${registry}/token?scope=repository:${image}:pull`));
    const askRegistry = (what: string) => ask(`${registry}/v2/${image}/${what}`, { Authorization: `Bearer ${token}`, Accept: manifestTypes.join(", ") });

    const answer = await askRegistry("manifests/latest");
    const found = answer.headers.get("docker-content-digest") ?? undefined;
    if (found !== undefined && found === seenImage) return;
    let manifest = await contentOf(answer);
    if (manifest.manifests) {
      const own = manifest.manifests.find(({ platform }: { platform?: { os: string } }) => platform?.os === "linux");
      if (!own) throw new Error("The latest image is not for Linux");
      manifest = await contentOf(askRegistry(`manifests/${own.digest}`));
    }
    const about = await contentOf(askRegistry(`blobs/${manifest.config.digest}`));
    const commit: unknown = about.config?.Labels?.[commitLabel];
    if (typeof commit !== "string") throw new Error("The latest image does not say which commit it was made from");

    news = commit === running ? [] : await newsIn(commit);
    latest = commit;
    seenImage = found;
  }

  async function newsIn(commit: string): Promise<string[]> {
    const { status, commits } = await contentOf(ask(`${api}/repos/${repo}/compare/${running}...${commit}`));
    // Otherwise it is older, such as when somebody has chosen a version that is not the latest yet.
    if (status !== "ahead") return [];
    return commits
      .map(({ commit }: { commit: { message: string } }) => commit.message.split("\n")[0]!)
      .reverse()
      .slice(0, mostNews);
  }

  return {
    current: async () => latest,
    async newsSince(version) {
      if (problem !== undefined) throw new Error(problem);
      return version === latest ? [] : news;
    },
    // An image is always made from a commit.
    hasUnfinished: async () => false,
    onChange(listener) {
      let hasEnded = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      async function lookAgain() {
        const before = JSON.stringify([latest, problem]);
        try {
          await look();
          problem = undefined;
        } catch (error) {
          problem = `GitHub did not say what the latest version is. ${error instanceof Error ? error.message : error}`;
        }
        if (hasEnded) return;
        if (JSON.stringify([latest, problem]) !== before) listener();
        timer = setTimeout(lookAgain, lookEvery);
      }
      void lookAgain();
      return () => {
        hasEnded = true;
        clearTimeout(timer);
      };
    },
  };
}

async function ask(address: string, headers: Record<string, string> = {}): Promise<Response> {
  const answer = await fetch(address, { headers, signal: AbortSignal.timeout(answerLimit) });
  if (!answer.ok) throw new Error(`${new URL(address).host} answered ${answer.status}`);
  return answer;
}

/** What GitHub says is not checked here. If it is something else than expected, `look` fails, and the page says that. */
async function contentOf(answer: Response | Promise<Response>): Promise<any> {
  return (await answer).json();
}
