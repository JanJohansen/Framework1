# 03: HTTPS

**What to build:** F1 is opened at `https://f1.home.johansenweb.dk` on the home network, and the browser trusts it.

**Blocked by:** 02

- [ ] The certificate comes by itself, and is renewed without anybody doing anything
- [ ] A computer, a phone and the tablet can open the page
- [x] The network address of each client in Admin is its own, and not that of Caddy
- [x] A client cannot make up its address
- [x] `http://` leads to `https://`
- [x] Caddy has its own Compose file, and F1 and Caddy can each be stopped and started without the other
- [x] The guide shows how something else than F1 gets HTTPS
- [x] Nothing can be reached from the internet
- [x] The guide says what to create at deSEC, at one.com and in the router

**As built:** tried on the computer of the owner with a certificate that Caddy made itself, 2026-12-27. The settings for deSEC are accepted by Caddy, but no certificate has been fetched with them yet. What is not ticked needs the server and the domain. F1 finds Caddy by the name in `F1_PROXY`.

**The DNS** has been set up by the owner, and deSEC answers for `home.johansenweb.dk` with a correct `DS` record, 2026-12-28.

**Tried on the server 2026-12-28:** the token and the DNS are right, but the first certificate failed, since Caddy looked for its record too early. It waits three minutes instead. With that, the certificate came, and the owner has opened the page at `https://f1.home.johansenweb.dk`. The tablet opens it too, 2026-12-28. Left to see: that it is renewed, that a phone can open the page, and the network address of each client in Admin.
