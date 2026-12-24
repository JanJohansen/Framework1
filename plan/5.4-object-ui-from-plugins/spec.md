# Spec: object UI from plugins

A plugin decides how its own objects look in the Explorer, as much or as little as it wants, and uses the same controls as the rest of F1.

[Architecture](../../docs/architecture.md#when-one-plugin-builds-on-another) · [Design](../../docs/design/object-ui.md) · [Decision](../../docs/decisions/0012-object-ui-is-for-a-type-and-uses-provided-components.md) · [Explorer design](../../docs/design/explorer.md)

## Decisions

By the owner, 2026-12-24:

- **The rules are those of a [node](../../docs/architecture.md#when-one-plugin-builds-on-another):** a part that is left out stays generic, one that is filled is replaced, one that is filled with nothing is removed, and everything can be replaced.
- **There are also slots that add something** to the generic look without replacing it, such as beside a port, below a port and below a card.
- **The generic look can always be shown** with a small button, so that a plugin cannot hide anything for good.
- **One UI is shown at a time.** The first type in the list of the object that has a UI decides. Of several plugins, the one that owns the object comes first, and then the one that was installed first. When there are several, a small selector chooses another.
- **No UI of its own for lamps for now.** A demo plugin shows what is possible.
- **The controls are a part of the common look, in the framework SDK.** Rows, cards and the history graph come from an Explorer SDK. The page and the Explorer provide the real ones, so that a change of the look reaches every plugin at once.
- **A plugin can describe configuration.**

## Out of scope

- UI for nodes, which comes with the flows.
- Moving the token of Home Assistant into the configuration. It stays in `.env` for now, see "Next" in the [plan](../README.md#next).

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Configuration from plugins](tickets/01-configuration-from-plugins.md) | Not started |
| [02 Shared controls](tickets/02-shared-controls.md) | Not started |
| [03 A look for a type](tickets/03-a-look-for-a-type.md) | Not started |
| [04 Building blocks of the Explorer](tickets/04-building-blocks-of-the-explorer.md) | Not started |
| [05 The demo plugin](tickets/05-the-demo-plugin.md) | Not started |
| [06 Check and clean up](tickets/06-check-and-clean-up.md) | Not started |
