# 0017: Secrets are readable in the database

**Status:** accepted, 2026-12-26

## Context

The token for Home Assistant and the login for TeamSpeak are set in Admin, and F1 must keep them. A plugin needs the real text to log in, so a hash is not enough. They were readable text in `.env` before.

## Decision

- A secret is kept as readable text in `framework1.sqlite`, as a field of the configuration with `secret: true`.
- Only the owner of the object gets the text. Everybody else, also an administrator, sees only whether it is set.
- Encrypting them was considered. It helps only if the key is kept somewhere else, and a backup would then be worthless without that key.

## Consequences

- Whoever can read the data folder or a backup can read the secrets. Both must be kept private.
- A backup that is put back on another computer has all that the plugins need.
- A secret goes over the network when it is typed in and when a plugin gets it. F1 uses `http`, which the owner accepts at home. F1 needs `https` before it is opened from outside.
