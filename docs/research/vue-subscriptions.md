# Subscriptions of Vue components

Result of a prototype, 2026-12-23. A page has many components that show live data. The question was how the client library finds out that a component is gone, so that it can cancel the subscription when the last one has closed.

**Vue's own cleanup works in every case that was tried. A weak reference does not notice in time.** The code is on the branch `prototype/vue-subscriptions`, in `prototypes/vue-subscriptions`. It ran with Vue 3.5.13 in Node, which has the same JavaScript engine as Chrome, but not in a real browser.

## The two ways

- **Vue's own cleanup:** Vue runs a function, given to [`onScopeDispose`](https://vuejs.org/api/reactivity-advanced.html#onscopedispose), when the component is removed.
- **A weak reference:** the library is told when the computer has cleaned the component out of memory. JavaScript [does not promise when that happens, or that it happens at all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/FinalizationRegistry).

| | Time from closing until it is noticed |
| --- | --- |
| Vue's own cleanup | At once |
| Weak reference, quiet page | 30 seconds, in three of three runs |
| Weak reference, page that constantly creates new objects | 0.2 seconds in three runs, 3 seconds in one |

A weak reference has a second problem: something that only listens, and that nothing else holds on to, stops receiving when memory is cleaned. No error is shown.

## Vue's own cleanup in difficult cases

| Case | Result |
| --- | --- |
| Two panels with the same log | One subscription, cancelled when the second closes |
| Two copies of the SDK on one page | One subscription, when both use the connection of the page |
| A component replaced by another that shows the same | Nothing is sent, when the library waits until the running code has finished before it decides |
| A component that subscribes some time after it was created | Cancelled correctly. If it was already removed, nothing is subscribed |
| A component that fails while it is created | Cancelled when Vue removes it |
| A page that is hidden but kept, with Vue's `KeepAlive` | Stays subscribed, because it still exists |

## What was not tested

- A real browser.
- A plugin in the fallback, with a different version of Vue. Only plain data and functions are shared, as in the [earlier prototype](slots-across-plugins.md).
