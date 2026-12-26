# Spec: Docker

F1 runs in a container on the home server of the owner, where it starts by itself. It is built after [settings of plugins in the UI](../README.md#steps-and-parts), as the owner decided 2026-12-26.

## Decisions

The owner decided these, 2026-12-26.

- **The server** is a Proxmox server with a virtual machine that runs Docker. The owner has a Docker Compose file for each container.
- **F1 provides a Compose file as an example,** and the owner adapts it. The image is made on the server, from the repo, and nothing is published.
- **Home Assistant and TeamSpeak are on the same server.** Their addresses must therefore be ones that can be reached from inside the container, and not `localhost`. That of TeamSpeak is not `localhost` today.
- **The data is a folder outside the container, and the backups stay in it,** in `backups`, as now. The owner takes care of copying them to somewhere else.
- **The time zone is `Europe/Copenhagen`,** as `TZ` in the Compose file. A container otherwise has UTC, which the nightly backup and the compacting by day would follow.

By which names F1 is opened is [not decided](../questions.md#83-docker).

## Tickets

Not divided into tickets yet.
