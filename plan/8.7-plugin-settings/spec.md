# Spec: settings of plugins in the UI

The addresses, the token and the login of Home Assistant and TeamSpeak are set in Admin instead of in the file `.env`. F1 can then be set up from a browser, which the owner wants before it moves to [Docker](../8.3-docker/spec.md). Approved 2026-12-26. The owner has tried that the secrets are saved, and it works, 2026-12-26.

How it works: [configuration of a plugin](../../docs/architecture.md#configuration-of-a-plugin), [Home Assistant](../../docs/design/home-assistant.md#connecting) and [TeamSpeak](../../docs/design/teamspeak.md#connecting).

## What it does

- Home Assistant and TeamSpeak have a button "Configuration" in Admin, with a named field for each setting.
- When it is saved, the plugin connects again at once, without a restart of F1.
- The window says what is wrong, such as a token that is not accepted.
- A backup has the settings too, so they come along to another computer.

## Decisions

The owner agreed to these, 2026-12-26:

- **Secrets are readable text in the database,** and are never shown again. See [decision 0017](../../docs/decisions/0017-secrets-are-readable-in-the-database.md).
- **It is accepted that a secret is sent unencrypted at home** when it is typed in.
- **The plugins no longer read `.env`.** The owner types the settings into Admin once.

Chosen while designing it, and easy to change:

- Each plugin has an object `connection` with its settings, so they are also in the Explorer.
- What F1 needs before it can start, such as the port and the data folder, stays in `.env` or the Compose file.

## Out of scope

- A free list of environment variables for a plugin
- Encryption, both of what is saved and of the network

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Home Assistant](tickets/01-home-assistant.md) | Done |
| [02 TeamSpeak](tickets/02-teamspeak.md) | Done |
