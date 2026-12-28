# 05: A new version from the page

**What to build:** the red button shows what is new on GitHub, and starts F1 with it.

**Blocked by:** 02

- [ ] The button comes within 10 minutes after a push that changes what runs, and not after one that only changes documents
- [x] F1 goes on while the image is made, and is only gone while it restarts
- [x] When the image cannot be made, F1 goes on and the page says why
- [x] Only a commit on `main` in the repo can be started
- [x] F1 has no access to Docker, and the updater has no open port
- [x] F1 works without the updater, and says that it cannot see new versions
- [x] The guide has the commands that go back to the version before and update the updater
- [x] `bun start` outside Docker works as before

**As built 2026-12-28:** tried with `bun run test:docker`, where the updater fetches a version from a registry of the test and starts F1 with it, on a made-up server with real folders. F1 looks every five minutes, and GitHub took less than a minute to make an image, so the button should come within 10. That is seen on the server.

**To get the button,** the owner replaces the Compose file of F1 on the server once, and runs `docker compose up -d`.

**Seen on the server 2026-12-28:** the button came after a push that changes what runs. That it does not come after one that only changes documents is still to be seen.
