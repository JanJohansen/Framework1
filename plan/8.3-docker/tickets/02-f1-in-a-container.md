# 02: F1 in a container

**What to build:** the owner starts F1 on the server with a Compose file, and opens it by the IP address of the server.

**Blocked by:** None

- [ ] The image is made from a clone of the repo, and F1 starts without building or fetching anything
- [ ] What is saved is still there when the container has been replaced by a new one
- [ ] F1 starts by itself when the server does, and saves everything when it is stopped
- [ ] No secrets, data or history of Git are in the image, and F1 does not run as root
- [ ] The nightly backup is made at 03:00 Danish time
- [ ] The command for an administrator code works in the container
- [ ] Home Assistant and TeamSpeak can be reached from it
- [ ] How much memory F1 with its plugins uses on the server is measured
- [ ] A guide tells the first installation from beginning to end
