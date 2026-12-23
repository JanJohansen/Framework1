# PROTOTYPE: reading Home Assistant

Throwaway code for [investigation 9](../../docs/investigations.md). It answers: do the rules for turning entities into live objects fit a real installation, and how often do values change?

```
bun prototypes/home-assistant/trial.ts            # reads for 60 seconds
bun prototypes/home-assistant/trial.ts 600        # reads for 10 minutes
bun prototypes/home-assistant/trial.ts 60 --names # also shows entity IDs, for looking at on this computer only
bun prototypes/home-assistant/fake-server.ts      # a tiny Home Assistant with made-up entities, on port 8199
```

Start it from the root of the repo, because Bun reads `.env` from the folder it is started in. The trial needs a file `.env` in the root of the repo, which Git ignores:

```
HOME_ASSISTANT_ADDRESS=http://homeassistant.local:8123
HOME_ASSISTANT_TOKEN=...
```

It only reads: `read-only-connection.ts` refuses to send any command that is not on its short list. Without `--names` it prints counts and no names, so that the result can be saved in the repo.
