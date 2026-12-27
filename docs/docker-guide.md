# F1 on a server with Docker

F1 and Caddy each need one file, `docker-compose.yml`, and one token in a file `.env` beside it. Docker does the rest. Why it is made like this is in the [design](design/docker.md), and how far it is built is in the [plan](../plan/8.3-docker/spec.md#tickets).

## F1

1. On GitHub, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with access to only the repo `Framework1`, and the permission **Contents: Read-only**.
2. Make a folder on the server, such as `f1`. Put [docker-compose.yml](../docker/f1/docker-compose.yml) in it, and a file `.env` with the token:

   ```
   GITHUB_TOKEN=github_pat_...
   ```

3. Start it in that folder. The first time takes some minutes.

   ```sh
   docker compose up -d --build
   ```

4. Open `http://<IP address of the server>:4100`. The page asks for a code, which this gives:

   ```sh
   docker compose exec f1 bun run administrator-code
   ```

What F1 saves is in `data` in the same folder. **The router must not forward port 4100 or 4101 from the internet.** In Admin, use the IP address of the server for Home Assistant and TeamSpeak, and not `localhost`, which is the container itself.

## HTTPS with Caddy

1. In the router, let `f1.home.johansenweb.dk` lead to the IP address of the server. In UniFi it is a local DNS record of the type A.
2. Make another folder, such as `caddy`. Put [docker-compose.yml](../docker/caddy/docker-compose.yml) in it, and a file `.env` with the token from deSEC:

   ```
   DESEC_TOKEN=...
   ```

3. Start it in that folder, after F1:

   ```sh
   docker compose up -d --build
   ```

Open `https://f1.home.johansenweb.dk` after a minute or two. A browser that was approved at the IP address is a new one here, and is approved again.

**Something else than F1** gets HTTPS with a block like that of F1 in the same file. Its container must be on the network `proxy`, and its name needs a record in the router. Then run the command in 3 again.

## A new version

The same command in the folder of F1 fetches the newest version, and starts F1 with it:

```sh
docker compose up -d --build
```

## When something is wrong

| What | Do |
| --- | --- |
| Anything | `docker compose logs` in the folder says what has happened |
| `could not read Username for 'https://github.com'` | The token in `.env` is missing, wrong or has expired |
| `network proxy declared as external, but could not be found` | Start F1 before Caddy |
| A phone or a tablet does not find the name | It asks another DNS service than the router. In Android, that is "Private DNS" in the settings of the network |

## The DNS

It has been set up for `home.johansenweb.dk`. For another domain: add `home.<domain>` at [deSEC](https://desec.io/), and make the `NS` records and then the `DS` record that it shows, for `home`, where the DNS of the domain is. Then change the name in both files.
