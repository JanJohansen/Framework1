# 07: The updater in the log

**What to build:** in Docker, the log also has what the updater does, such as downloading the image.

**Blocked by:** 06

- [x] The updater writes its output where F1 can read it
- [x] F1 shows it while it waits, and the new version shows the rest
- [x] An older `docker-compose.yml` works as before, without these lines
- [x] The guide says that `docker-compose.yml` must be fetched once on the server
