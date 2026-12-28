# 02: F1 in a container

**What to build:** the owner starts F1 on the server with a Compose file, and opens it by the IP address of the server.

**Blocked by:** None

- [x] The image is made from the repo, and F1 starts without building or fetching anything
- [x] What is saved is still there when the container has been replaced by a new one
- [x] One Compose file is all that is needed for F1, and one with a token for Caddy. The owner found the first guide too laborious, 2026-12-28
- [ ] F1 starts by itself when the server does, and saves everything when it is stopped
- [x] No secrets, data or history of Git are in the image, and F1 does not run as root
- [x] The nightly backup is made at 03:00 Danish time
- [x] The command for an administrator code works in the container
- [x] Home Assistant and TeamSpeak can be reached from it
- [x] How much memory F1 with its plugins uses on the server is measured
- [x] A guide tells the first installation from beginning to end

**As built:** tried in Docker on the computer of the owner with `bun run test:docker`, 2026-12-27. The clock in the container is that of Denmark, and F1 ends by itself in half a second when it is stopped. With all plugins and without any devices it used 126 MB of memory, and the image takes 573 MB. What is not ticked needs the server.

**Tried on the server by the owner 2026-12-28:** F1 runs, a restart is very fast, and the browsers connect again. What is not ticked has not been looked at.

**Changed 2026-12-28:** the repo is public, and GitHub makes the image. The server only downloads it.

**Measured on the server 2026-12-28:** F1 with its plugins uses 250 MiB of memory and 5 % of a processor, and the updater 1 MiB. The owner sees the backup from the night, and that the plugins are connected. Whether F1 starts by itself is seen the next time the server is restarted.
