# Docker design

Approved by the owner, 2026-12-27. How F1 runs on the home server, gets new versions and is opened with HTTPS. What the owner has decided, and how far it is built, is in the [spec](../../plan/8.3-docker/spec.md). The [guide](../docker-guide.md) tells how it is installed.

## The containers

| Container | Does | Can be reached at |
| --- | --- | --- |
| `f1` | Runs F1 with all its plugins | Port 4100 for the page and other clients, and 4101 for agents |
| `caddy` | Has the certificate, and passes `https://f1.home.johansenweb.dk` on to `f1` | Ports 443 and 80. Port 80 only leads to 443 |
| `updater` | Downloads a new version when it is asked to, and starts `f1` with it | Nothing |

**Caddy has a Compose file of its own,** as the owner wants, 2026-12-27, since it may serve other things than F1 later. `f1` and `updater` are together in another. Caddy and `f1` find each other on a Docker network, `proxy`, that the file of F1 makes. After that, each can be stopped, changed and updated without the other.

All ports are for the home network. The router forwards none of them.

Port 4100 stays open beside HTTPS, for small devices and as a way in when something is wrong with the certificate. A browser that uses it is another client than the same browser at the HTTPS address.

## The folders on the server

```
f1/
  docker-compose.yml   from the repo
  data/                what F1 has saved, with the backups

caddy/
  docker-compose.yml   from the repo, with which name leads to which container
  .env                 the token from deSEC
  data/                the certificates
```

**One file each is enough,** as the owner asked for, 2026-12-28. The image comes from GitHub, and what Caddy needs is written in its Compose file. That of F1 also makes the folder and the network.

## The image

- **GitHub makes it** from each commit on `main` that changes what runs, as the owner decided 2026-12-28. It is published only when F1 has started from it and served its page. Anybody can download it, as they can the source.
- **Its names are `latest` and the ID of the commit,** so an older version can be chosen.
- **It holds everything that runs:** Bun, the packages in the versions of `bun.lock`, and the finished page and plugins. Nothing is built or fetched when the container starts.
- **It knows which commit it was made from.** The history of Git is not in it.
- **No secrets and no data are in it.** Only what F1 runs from is let in when it is made, so anything else is left out without being named.
- **F1 does not run as root,** and the data folder belongs to the user that it runs as.
- **It has time to save when it is stopped,** a minute instead of the 10 seconds that Docker gives. A plugin that has not ended after 10 seconds is ended by force, and the log says which one. The log also says when F1 begins to stop and when it has stopped.

## A new version

The page looks as [today](updating.md): the notification, what is new, and "Restart with the new version". Only where it comes from is different.

1. F1 looks on GitHub every five minutes for a newer image, and for the commits since its own when there is one. Both can be read without a token. F1 never waits for the answer, so it starts as fast without the internet.
   It tells about the version only when all of it can be downloaded, by the ID of its commit. GitHub can go on saying now and then that a new image is not there, for minutes after it was published. F1 therefore asks five times for each name, and again a minute later. It is no guarantee, but makes it unlikely that the download fails.
2. When an administrator presses the button, F1 writes in a folder that it shares with the updater which commit it wants.
3. The updater downloads the image of that commit while F1 runs. If it fails, F1 goes on, and the page says why.
4. The updater starts `f1` again with the new image, as `docker compose up -d` does it. Open pages load themselves again. The old image is then removed from the server, which would otherwise fill its disk.

- **F1 has no access to Docker, and the updater has no open port.** Whoever controls Docker controls the whole virtual machine. All that F1 can ask for is an image of F1 from the same place, by the ID of its commit.
- **All images are kept on GitHub,** and the guide says how one goes back. It is not done automatically, since a new version may have converted what is saved. The backup from the night before may then be needed too.
- **The updater is not updated by the button.** It is a short script in the Compose file of F1, so a server still needs only that file. It is seldom changed. The guide has the command.
- **They talk through files in two folders,** and each can only write in its own. The updater has no network at all.
- **What is new also has the commits that only change documents,** when there is a new image too. None of them gives a new version on its own.
- **When the Compose file asks for a certain version,** the button does not replace it, and the page says so.
- **The output of the updater is in [the log of F1](updating.md#the-log).** The updater writes it in the file `log`, which F1 reads. The new version continues where the one before was stopped. With an older Compose file, these lines are missing and the rest works.
- **The container runs the supervisor,** as `bun start` does, which keeps the log and passes on that F1 is to stop.
- **If the updater does not run,** F1 works as before, and `f1/update` says in `error` that it cannot see whether there is a new version.

## HTTPS

- **The certificate is from Let's Encrypt,** and Caddy gets and renews it. The proof is a DNS record that changes each time.
- **deSEC has the DNS of `home.johansenweb.dk` and nothing else.** one.com has fixed `NS` and `DS` records for `home`, and keeps the rest of the domain. The key to deSEC is only given to Caddy.
- **Something else gets HTTPS** with a few lines in the Compose file of Caddy and the network `proxy`. Its name is beside that of F1, such as `ha.home.johansenweb.dk`, so nothing new is needed at one.com.
- **The router leads the name to the server at home.** A device that asks another DNS service, such as an Android with "Private DNS", does not see that. If it is needed, deSEC gets a fixed record with the home address of the server. It would tell the internet that address, which cannot be reached from there.
- **Caddy waits three minutes for its record to be seen, and does not look for it.** On the server of the owner, it looked too early, and the DNS service then remembered for an hour that there was no record, 2026-12-28. What else it asks, it asks a public DNS service, since the router would answer for the same name.
- **The name is seen in the public lists of certificates.**
- **F1 believes what Caddy says about where a browser is,** and nobody else. Otherwise, all clients would be shown with the address of Caddy, or could make up their own.

## MCP

They use `http://f1.home.johansenweb.dk:4101/mcp`, directly and without HTTPS. The links to pages that they get begin with `https://`.

The plugin answers only the home network, and must therefore see the real address of the sender. Docker on the server of the owner shows it, as was seen 2026-12-28. Where it does not, the container can use the network of the server directly, or the firewall there can decide who reaches the port.

## Agents

The plugins for [agents](talking.md#the-agent-plugins-in-home-1) are in the image, and an administrator adds them in Admin. The simple harness needs nothing else than a model that can be reached. Pi and Git are not in the image.

An agent and its commands run in the container of F1, as the same user as F1. A command can therefore read and change all that F1 has saved, and reaches the home network, but it can neither change the program of F1 nor reach Docker. `bun run test:docker` checks it. The only fence is that F1 asks before a command runs. See [what it can reach](../docker-guide.md#ai-agents).

## An app on the tablet

With HTTPS, a browser can install F1, and it then opens without the address bar. The server makes what it needs from what the [app](framework-and-apps.md#an-app) says: `app.webmanifest` with its name and the colours, and the icons in `apps/home/icons`. `bun tools/make-icons.ts apps/home/icons` makes the PNG files from `icon.svg`.

- **It opens what was open last,** such as the dashboard. The browser and the app are the same client, so it is approved once.
- **F1 does not work without the server,** so nothing is kept for use without a connection.

## What is new in F1

| From outside | For | Goes in |
| --- | --- | --- |
| The image of Bun | Running F1 | `f1` |
| Caddy, with its [module for deSEC](https://github.com/caddy-dns/desec) | HTTPS | `caddy` |
| The image with the command line of Docker | New versions | `updater` |
| The image of a registry | Images that `bun run test:docker` publishes to itself | Only in that test |
