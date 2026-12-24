# 03: A look for a type

**What to build:** A plugin replaces, removes or adds to parts of how an object is shown.

**Blocked by:** 02

- [x] `fills` and `fillTemplate` in the framework SDK, and `@f1/explorer-sdk` with `ObjectTemplate`
- [x] All slots of the [design](../../../docs/design/object-ui.md), left out, filled, and filled with nothing
- [x] The right one of several is shown, and the user can choose another or the generic one
- [x] One that fails is replaced by the generic look, with the reason
- [x] Styles do not leak in either direction

**As built:** The first installed is the one whose object came first to the Core DB, which now keeps that order over a restart. A look that fails before anything is shown is replaced. One that fails later, such as after a click, stays with the reason above it.
