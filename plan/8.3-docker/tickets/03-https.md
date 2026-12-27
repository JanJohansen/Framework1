# 03: HTTPS

**What to build:** F1 is opened at `https://f1.home.johansenweb.dk` on the home network, and the browser trusts it.

**Blocked by:** 02

- [ ] The certificate comes by itself, and is renewed without anybody doing anything
- [ ] A computer, a phone and the tablet can open the page
- [ ] The network address of each client in Admin is its own, and not that of Caddy
- [ ] A client cannot make up its address
- [ ] `http://` leads to `https://`
- [ ] Caddy has its own Compose file, and F1 and Caddy can each be stopped and started without the other
- [ ] The guide shows how something else than F1 gets HTTPS
- [ ] Nothing can be reached from the internet
- [ ] The guide says what to create at deSEC, at one.com and in the router
