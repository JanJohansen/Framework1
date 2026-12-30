# Prototype: the new UI

Throwaway code. It answers one question: how is F1 to look, and which UI library does it use? See `plan/15.1-the-new-ui` on `main`.

```
bun install
bun start
```

Then open `http://localhost:4500`. The yellow bar changes the version, the theme and the size, and the address follows.

- **1. Reka UI,** with a new design: `src/reka`
- **2. Nuxt UI,** as it comes: `src/nuxt`
- **3. Vuetify,** as it comes: `src/vuetify`
- **4. Without a library,** the frame of today with what is wrong corrected: `src/own`

The home is made up, and is in `src/home.ts`. Nothing is connected to F1, and nothing is saved. Flows, History and Notifications cannot be opened, and buttons such as Edit, Run and Rename do nothing.
