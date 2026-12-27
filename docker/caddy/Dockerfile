# Caddy with the module that proves to Let's Encrypt, through the DNS service deSEC, that the domain is yours.
FROM caddy:2.11.9-builder AS built
RUN xcaddy build v2.11.9 --with github.com/caddy-dns/desec

FROM caddy:2.11.9
COPY --from=built /usr/bin/caddy /usr/bin/caddy
