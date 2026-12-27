# F1 on a server with Docker

How F1 is installed on a server at home, from beginning to end. Why it is made like this is in the [design](design/docker.md), and how far it is built is in the [plan](../plan/8.3-docker/spec.md#tickets).

The server needs Docker with Compose, and Git. The commands are for Linux. F1 is in `/opt/f1` here, but may be anywhere.

## 1. The folder

```sh
sudo mkdir -p /opt/f1 && sudo chown "$USER" /opt/f1
cd /opt/f1
mkdir data && sudo chown 1000:1000 data
```

F1 runs as user 1000 in the container, so `data` must belong to that number. If it does not, F1 stops with `unable to open database file`.

## 2. A key that may only read the repo

```sh
ssh-keygen -t ed25519 -N "" -C "f1 on the server" -f github-key
cat github-key.pub
```

Add the line that is printed on GitHub, in the repo under **Settings**, **Deploy keys**, **Add deploy key**. Leave "Allow write access" off.

## 3. The repo and the settings

```sh
git -c core.sshCommand="ssh -i /opt/f1/github-key -o IdentitiesOnly=yes" clone git@github.com:JanJohansen/Framework1.git repo
git -C repo config core.sshCommand "ssh -i /opt/f1/github-key -o IdentitiesOnly=yes"
cp repo/docker/f1/compose.yaml compose.yaml
cp repo/docker/f1/.env.example .env
```

Look through `compose.yaml` and change what should be different. It is outside `repo`, so new versions do not touch it. Write the name that F1 is to have in `.env`, such as `F1_NAMES=f1.home.example.com`. F1 can also be opened by the IP address of the server, whatever is there.

## 4. Starting it

The first line makes the network where Caddy finds F1 later. It is made only once.

```sh
docker network create proxy
docker compose up --detach --build
docker compose logs f1
```

The first time takes some minutes. F1 then starts by itself together with the server.

Open `http://<IP address of the server>:4100`. The page waits for approval. Get a code for it on the server, and enter it on the page:

```sh
docker compose exec f1 bun run administrator-code
```

Home Assistant and TeamSpeak are set up on the page, in Admin. Use the IP address of the server for them and not `localhost`, which is the container itself.

**The router must not forward port 4100 or 4101 from the internet.**

## 5. HTTPS with Caddy

Caddy has a folder and a Compose file of its own, since it can give other things than F1 HTTPS too. The certificate is from Let's Encrypt, and nothing has to be open to the internet. In the examples, the domain is `example.com`, and everything at home has a name that ends in `home.example.com`.

**The DNS, once:**

1. Add the domain `home.example.com` at [deSEC](https://desec.io/). It shows the names of its name servers, and the values for `DS`.
2. Where the DNS of `example.com` is, make an `NS` record for `home` with each of those name servers.
3. Then make the `DS` record for `home` there, exactly as deSEC shows it. If it is wrong, the name does not work at all.
4. Make a token at deSEC, and keep it as a password.

**In the router:** let `f1.home.example.com` lead to the IP address of the server. In UniFi it is a local DNS record of the type A.

**On the server:**

```sh
sudo mkdir -p /opt/caddy && sudo chown "$USER" /opt/caddy
cp /opt/f1/repo/docker/caddy/{Dockerfile,compose.yaml,Caddyfile} /opt/caddy
cd /opt/caddy
install -m 600 /opt/f1/repo/docker/caddy/.env.example .env
```

Write the token in `.env`, and the name in `Caddyfile` instead of `f1.home.example.com`. It must be the same as in `F1_NAMES`. Then:

```sh
docker compose up --detach --build
docker compose logs --follow caddy
```

It says `certificate obtained successfully` after a minute or two. Open `https://f1.home.example.com`. A browser that was approved at the IP address is a new one here, and is approved again.

If a phone or a tablet does not find the name, it asks another DNS service than the router. In Android, that is "Private DNS" in the settings of the network.

**Something else than F1** gets HTTPS with a block of its own in `Caddyfile`, as the example at the end of it shows. Its container must be on the network `proxy`, and its name needs a record in the router. Then run `docker compose restart caddy`.

## A new version

```sh
cd /opt/f1
git -C repo pull
docker compose up --detach --build
```

F1 goes on while the image is made, and is then gone for a few seconds.

## Other commands

| Command | Does |
| --- | --- |
| `docker compose logs --follow f1` | Shows what F1 writes |
| `docker compose stop f1` | Saves everything and stops F1, also after the server has been restarted |
| `docker compose start f1` | Starts it again |
| `docker stats --no-stream` | Shows how much memory it uses |
