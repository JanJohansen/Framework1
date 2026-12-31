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
/** How often each name is asked for before the version counts as there. GitHub has many servers, and some learn about a new image minutes after the others. */
const timesAsked = 5;
/** So many looks in a row must find all of it. */
const looksNeeded = 2;
/** So many looks in a row must find no latest image before it is told about as a problem. */
const looksToFail = 3;

export interface PublishedVersionsOptions extends PublishedAt {
  /** The commit that the F1 that runs was made from. */
  running: string;
  registry?: string;
  api?: string;
  /** In milliseconds. GitHub allows 60 questions about commits in an hour, and those are only asked when there is another image. */
  lookEvery?: number;
  /** In milliseconds. How soon it looks again when there is a version that cannot be downloaded for sure yet. */
  confirmEvery?: number;
}

/**
 * The versions of F1 that GitHub has made an image of, each of which is a commit. It looks from when `onChange` is called and until that is
 * ended. The other functions answer at once with what was seen last, so that F1 never waits for the internet, and starts without it.
 * A version counts only when all of it can be downloaded, since GitHub can name an image before it gives it to everybody.
 */
export function publishedVersions({ running, image, repo, registry = "https://ghcr.io", api = "https://api.github.com", lookEvery = 5 * 60_000, confirmEvery = 60_000 }: PublishedVersionsOptions): Versions {
  let latest = running;
  let news: string[] = [];
  let problem: string | undefined;
  /** Which image `latest` and `news` are about. */
  let seenImage: string | undefined;
  /** The image that is not told about yet, and how many looks in a row have found all of it. */
  let coming: { image: string | undefined; looks: number } | undefined;
  /** How many looks in a row have not found any latest image. */
  let looksWithout = 0;
  /** The image that the log has told that F1 waits for. */
  let waitsFor: string | undefined;

  /** Finds the latest image, and what is new in it when it is another than before. */
  async function look() {
    const { token } = await contentOf(ask(`${registry}/token?scope=repository:${image}:pull`));
    // On a connection of its own each time, which can lead to another server.
    const askRegistry = (what: string, method = "GET", allowed: readonly number[] = []) =>
      ask(`${registry}/v2/${image}/${what}`, { method, keepalive: false, headers: { Authorization: `Bearer ${token}`, Accept: manifestTypes.join(", ") } }, allowed);

    const answer = await askRegistry("manifests/latest", "GET", looksWithout + 1 < looksToFail ? [404] : []);
    // It can be there again at the next look, so this is not worth telling the first time.
    if (answer.status === 404) return void looksWithout++;
    looksWithout = 0;
    const found = answer.headers.get("docker-content-digest") ?? undefined;
    if (found !== undefined && found === seenImage) return void (coming = undefined);
    if (coming?.image !== found) coming = { image: found, looks: 0 };
    let manifest = await contentOf(answer);
    const names = found === undefined ? [] : [found];
    if (manifest.manifests) {
      const own = manifest.manifests.find(({ platform }: { platform?: { os: string } }) => platform?.os === "linux");
      if (!own) throw new Error("The latest image is not for Linux");
      const ownManifest = await askWhenThere(`manifests/${own.digest}`);
      if (!ownManifest) return wait();
      manifest = await contentOf(ownManifest);
      names.push(own.digest);
    }
    const description = await askWhenThere(`blobs/${manifest.config.digest}`);
    if (!description) return wait();
    const about = await contentOf(description);
    const commit: unknown = about.config?.Labels?.[commitLabel];
    if (typeof commit !== "string") throw new Error("The latest image does not say which commit it was made from");

    if (commit !== running) {
      // The updater asks for the ID of the commit, and Docker then for the rest.
      const manifests = [commit, ...names].flatMap((name) => Array<string>(timesAsked).fill(`manifests/${name}`));
      const layers = (manifest.layers ?? []).map(({ digest }: { digest: string }) => `blobs/${digest}`);
      const areThere = await Promise.all([...manifests, ...layers].map((what) => isThere(what)));
      if (areThere.includes(false)) return wait();
      if (++coming!.looks < looksNeeded) return;
    }
    news = commit === running ? [] : await newsIn(commit);
    latest = commit;
    seenImage = found;
    coming = undefined;

    /** `undefined` when GitHub does not have it, at least not on the server that answered. Other problems are told about. */
    async function askWhenThere(what: string): Promise<Response | undefined> {
      const given = await askRegistry(what, "GET", [404]);
      return given.status === 404 ? undefined : given;
    }
    /** Only asks whether it is there, since a layer can be large. */
    async function isThere(what: string): Promise<boolean> {
      return (await askRegistry(what, "HEAD", [404])).status !== 404;
    }
    function wait() {
      coming!.looks = 0;
      if (waitsFor === found) return;
      waitsFor = found;
      console.log("GitHub has a new version, but not all of it can be downloaded yet. It is told about when it can");
    }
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
        timer = setTimeout(lookAgain, coming || looksWithout > 0 ? Math.min(confirmEvery, lookEvery) : lookEvery);
      }
      void lookAgain();
      return () => {
        hasEnded = true;
        clearTimeout(timer);
      };
    },
  };
}

/** Fails when the answer is no success, unless its status is one of those that are `allowed`. */
async function ask(address: string, request: RequestInit = {}, allowed: readonly number[] = []): Promise<Response> {
  const answer = await fetch(address, { ...request, signal: AbortSignal.timeout(answerLimit) });
  if (!answer.ok && !allowed.includes(answer.status)) throw new Error(`${new URL(address).host} answered ${answer.status}`);
  return answer;
}

/** What GitHub says is not checked here. If it is something else than expected, `look` fails, and the page says that. */
async function contentOf(answer: Response | Promise<Response>): Promise<any> {
  return (await answer).json();
}
