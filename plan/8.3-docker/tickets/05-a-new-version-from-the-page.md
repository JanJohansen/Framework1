# 05: A new version from the page

**What to build:** the red button shows what is new on GitHub, and starts F1 with it.

**Blocked by:** 02

- [ ] The button comes within 10 minutes after a push that changes what runs, and not after one that only changes documents
- [ ] F1 goes on while the image is made, and is only gone while it restarts
- [ ] When the image cannot be made, F1 goes on and the page says why
- [ ] Only a commit on `main` in the repo can be started
- [ ] F1 has no access to Docker, and the updater has no open port
- [ ] F1 works without the updater, and says that it cannot see new versions
- [ ] The guide has the commands that go back to the version before and update the updater
- [ ] `bun start` outside Docker works as before
