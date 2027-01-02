# 12: The page shows the command for Docker

The owner had to approve a browser again on the server with Docker, 2027-01-02. The page suggested `bun run administrator-code`, which does not exist on the server outside the container. The log showed the right command.

**What to build:** the page that waits for approval shows the same command as the log.

**Blocked by:** None

- [x] In a container, the page shows `docker compose exec f1` and then the command of the app
- [x] Outside a container, the command is as before
- [x] The page and the log get the command from the same function
- [ ] The owner has seen it on the server
