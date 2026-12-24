# A scope decides how long subscriptions live

Every subscription belongs to a scope, which is closed when the part of the program that needed it is gone: a Vue component, a script in a flow, or the whole program. Closing it cancels everything it has subscribed to. In a component, Vue's own cleanup closes the scope. All scopes in a program share one connection, which subscribes once at the hub however many scopes need the same data.

Fan-out depends on this. The owner of an object can only stop sending when the last one that needed the data has really cancelled, and an author who must remember to cancel will sometimes forget.

## Considered Options

- **Weak references**, where the library notices that a component has been cleaned out of memory. Nothing would have to be closed, but JavaScript does not promise when that happens. In a [prototype](../research/vue-subscriptions.md) it took 30 seconds on a quiet page. A listener that nothing else holds on to would also stop without an error.
- **The author cancels each subscription.** Simple for the SDK, but forgotten in one place it keeps data flowing for as long as the page is open.
- **A helper for Vue only.** Enough for pages, but the flow engine has the same need for scripts, and would have to solve it again.

## Consequences

- Each plugin on a page contains its own copy of the SDK, so the page must provide the one connection that they all use. What passes between the connection and a scope must stay stable between versions.
- Code outside Vue must close the scopes it makes.
