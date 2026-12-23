# PROTOTYPE: subscriptions of Vue components

Throwaway code. It answers: when are a component's subscriptions cancelled, with Vue's own cleanup and with weak references, and can several copies of the SDK on one page share one connection?

```
npm install
npm start     # up to a minute, all parts at the same time
```

`sdk.ts` is a sketch of the client library. The result is in `docs/research/vue-subscriptions.md`.
