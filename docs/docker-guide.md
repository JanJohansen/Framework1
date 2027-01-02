# F1 on a server with Docker

F1 and Caddy each need one file, `docker-compose.yml`, and Caddy also a token. Docker does the rest. Why it is made like this is in the [design](design/docker.md), and how far it is built is in the [plan](../plan/8.3-docker/spec.md#tickets).

## F1

1. Make a folder on the server, such as `f1`, and put [docker-compose.yml](../apps/home/docker/f1/docker-compose.yml) in it.
2. Start it in that folder:

   ```sh
   docker compose up -d
   ```

3. Open `http://<IP address of the server>:4100`. The first browser becomes an administrator, so do it right after the start. It approves the others in Admin.

   If no browser is an administrator any more, this gives a code for the page:

   ```sh
   docker compose exec f1 bun run administrator-code
   ```

What F1 saves is in `data` in the same folder. **The router must not forward port 4100 or 4101 from the internet.** In Admin, use the IP address of the server for Home Assistant and TeamSpeak, and not `localhost`, which is the container itself.

**Music for the plugin Audio** is a folder on the server that the container can read. Add it below `volumes` of `f1` in `docker-compose.yml`, run `docker compose up -d`, and choose `/music` as the music folder on the page Audio:

```yaml
      - /srv/music:/music:ro
```

## AI agents

Home 1 can run agents of its own, which answer in flows. They are not there from the start.

1. Open **Admin**, **Plugins**. Under **Available**, add **Model providers**, **Simple harness** and **Agents**.
2. Open **Agents**, **Configuration**, and click **New model provider**. Enter the address of the program with the models, such as `http://192.168.1.20:8888/v1`. `127.0.0.1` is the container itself, and not the computer with the models. That program must accept connections from the network.
3. Go on with [an agent in a flow](agents-guide.md#10-use-an-agent-in-a-flow).

**An agent works in the container.** Without another folder, it gets an empty one of its own, `/data/plugin-files/orchestrator/agents/member-1`, which is `data/plugin-files/…` on the server. It is not in the backups. For another folder on the server, add a volume as for music above, and enter its path in the container.

**What a command of an agent can reach:**

| What | Access |
| --- | --- |
| Everything in `/data` | Read and change. That is all that F1 has saved, also the token of Home Assistant |
| The home network and the internet | Yes |
| The program of F1, in `/f1` | Read only |
| Other files on the server, Docker and the updater | None, except the volumes that the container has |

The container has `sh` and Bun, and no Git. Teams that work on a project need Git, and therefore [Agents 1](agents-guide.md).

F1 asks you before each command that is not on the list of the agent. Choose the permission mode **Plan** for an agent that only answers, since it then runs only the commands on its list, and the list is empty from the start.

## HTTPS with Caddy

1. In the router, let `f1.home.johansenweb.dk` lead to the IP address of the server. In UniFi it is a local DNS record of the type A.
2. Make another folder, such as `caddy`. Put [docker-compose.yml](../apps/home/docker/caddy/docker-compose.yml) in it, and a file `.env` with the token from deSEC:

   ```
   DESEC_TOKEN=...
   ```

3. Start it in that folder, after F1:

   ```sh
   docker compose up -d
   ```

   The first time takes a minute or two, since Caddy is made on the server.

Open `https://f1.home.johansenweb.dk` after about five minutes. Until Caddy has the certificate, the browser says `ERR_SSL_PROTOCOL_ERROR`. A browser that was approved at the IP address is a new one here, and is approved again.

**Something else than F1** gets HTTPS with a block like that of F1 in the same file. Its container must be on the network `proxy`, and its name needs a record in the router. Then run `docker compose up -d --force-recreate`.

## A new version

When there is one, administrators get a notification that leads to Admin, where they see what is new. "Restart with the new version" fetches it and starts F1 with it.

**You see which version runs** at the top of Admin, such as `2026-12-28.3`, which is the third of that day. Beside it is the beginning of the ID of its commit.

**The Compose file changes seldom,** and the button does not change it. When it has, put the new one from the repo in the folder of F1, and run this there. It also updates the updater, and fetches the newest version of F1:

```sh
docker compose up -d
```

**To go back to an older version,** write the ID of its commit instead of `latest` in the Compose file, and run the command again. Until `latest` is there again, Admin only says that a version has been chosen. A newer version may have converted what is saved, so the backup from before can be needed too.

## F1 as an app

It must be opened with HTTPS. On an Android tablet or phone, open `https://f1.home.johansenweb.dk` in Chrome, and choose "Install app" or "Add to home screen" in the menu of Chrome. In Edge and Chrome on a computer, there is an icon for it in the address bar.

F1 is then opened with its own icon and without the address bar, and shows what was open last. A browser that is approved already does not have to be approved again. New versions come by themselves, as in the browser.

## Moving F1 from another computer

Everything comes along: flows, dashboards, history, tags, agents, and the settings of the plugins with the token of Home Assistant. **What is in F1 on the server is replaced,** also which browsers and agents are approved there. F1 on the server saves how it was first, so it can be undone.

1. Update both to the newest version. A backup from a newer version may not work in an older one.
2. In the old F1, open Backup in Admin. Choose "Download now", and then "Download history now".
3. **Stop the old F1.** The flows run on the server as soon as they are there, and two would control the same lamps.
4. On the server, open Backup in Admin. Choose "Upload a backup" with the file `framework1-….sqlite`, and then "Put back" beside it in the list.
5. The page now asks for approval, since the server only knows the browsers from the old F1. Get a code in the folder of F1, and write it on the page:

   ```sh
   docker compose exec f1 bun run administrator-code
   ```

6. Upload and restore `framework1-history-….sqlite` in the same way. F1 asks Home Assistant for the time between the download and now.
7. See in Admin that each plugin has a green dot. An address with `localhost` must be changed to the IP address of the server.
8. Approve the other browsers and the tablet in Admin.
9. In the settings of each agent, change the address to `http://f1.home.johansenweb.dk:4101/mcp`. It keeps its key from the old F1. One that was added on the server before the move is gone, and is added again.

**To use the old F1 for something else afterwards,** such as development, give its folder `data` another name first, such as `data-before-the-move`. It then starts empty. Keep that folder until you trust the server. If the old F1 is started with it, its flows run again.

## When something is wrong

| What | Do |
| --- | --- |
| Anything | The tab Log in Admin, or `docker compose logs` in the folder |
| A red header says that the disk is full, or the log says that F1 has not started for that reason | [Free up space on the disk](#the-disk-is-full) |
| The tab Log has no lines from Docker during an update | The Compose file is from before 2027-01-01. [Fetch the new one](#a-new-version) once |
| `network proxy declared as external, but could not be found` | Start F1 before Caddy |
| The page never says that there is a new version | Look at `Update` in the Explorer, which says why, and at `docker compose logs updater`. The updater needs that F1 was started with `docker compose up -d` in the folder with the Compose file |
| An agent says that F1 requires authentication, or that it failed to fetch authorization server metadata | F1 does not know its key, or gets none. F1 has no sign-in for agents, so "Authorize" cannot work. Add the agent again under MCP in Admin, and write the new key in its settings. The old one is removed among the clients in Admin |
| A phone or a tablet does not find the name | It asks another DNS service than the router. In Android, that is "Private DNS" in the settings of the network |

### The disk is full

F1 works again by itself within a minute when there is space. It does not have to be restarted.

1. See what takes the space: `df -h`, and `docker system df` for what Docker has.
2. Remove images that no container uses: `docker image prune --all`. Images are downloaded again when they are needed.
3. Look at the rest of the server. Something else than F1 can have filled the disk.
4. Old backups in `data/backups` can be moved to another disk. Keep the latest.

**Never delete these files in `data`,** also when F1 is stopped:

| File | What is in it |
| --- | --- |
| `framework1.sqlite` | Everything but history |
| `history.sqlite` | History |
| Those that end in `-wal` and `-shm` | The latest changes to the two databases, which are not in the files above yet. Without them, changes are lost or the database is damaged |
| The folder `plugin-files` | What plugins have saved, such as audio files |

To make the history smaller, delete history or choose shorter ages in the tab Retention on the page History, while F1 runs.

## The DNS

It has been set up for `home.johansenweb.dk`. For another domain: add `home.<domain>` at [deSEC](https://desec.io/), and make the `NS` records and then the `DS` record that it shows, for `home`, where the DNS of the domain is. Then change the name in both files.
