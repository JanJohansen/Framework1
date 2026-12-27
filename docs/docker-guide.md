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
```

Look through `compose.yaml` and change what should be different. It is outside `repo`, so new versions do not touch it. Without other settings, F1 is opened by the IP address of the server. To open it by a name too, write a file `.env` beside it:

```
F1_NAMES=f1.home.example.com
```

## 4. Starting it

```sh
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
