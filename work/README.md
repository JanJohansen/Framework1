# Work list

Every spec and ticket, with its status. The steps themselves are described in the [plan](../docs/plan.md).

## Next

What comes next, in the suggested order. This is the only list of it: something that is put off is added here at once, and is moved to a part with tickets when the owner starts it.

| # | What | Waits for |
| --- | --- | --- |
| 1 | **How we work.** The owner finds the structure of plans, tickets and documents confusing. The status of the same work is written in up to six places (ticket, this list, plan, spec, ADR, design document), and they contradicted each other. Decide on fewer places, and on what a ticket is for feedback that comes while the owner tries something | The owner's answers |
| 2 | **The look of the UI, and whether to use a UI library.** The owner expects a much better UI than today's, and thinks that plugins may not have to share the library. The owner's earlier project is the inspiration, not a finished design: one card for each group of ports with a coloured badge (In, Out, Event, Call) and a count, filters for the groups, one row for each port with its name, value type, description, control and unit, small buttons for history and links, and calls with "Invoke". Includes [what the reviews left open](5.3-property-editor/ui-review.md) | The owner's answers, then a prototype |
| 3 | **Names of ports.** The panel makes a name from the entity ID, which gives "Light 2 on level" beside "Office light 2 power on color temperature", because an entity keeps its old ID when its device is renamed. Two switches on one device are both "On". Home Assistant knows the name without the device, such as "On level" | The owner's answers. Needs a name in the description of a port, which changes the protocol |
| 4 | **Settings and buttons of a device.** "On level", "Power on behavior" and the like can be set in Home Assistant, but are only outputs in F1. "Identify" is a button, and should be a call. Colour temperature, colour, and switches such as a wall plug can only be read too. Each needs a new command in the fixed list of what the plugin may send | The owner's answers, since it widens what the plugin may do |
| 5 | **"Type" instead of "kind" everywhere,** in code, protocol and documents, as the [glossary](../GLOSSARY.md) says. Left: the output `kind` of a client in the protocol with its tests, `ClientKind`, `outbox.ts`, `own-calls.ts` and `own-on-demand.ts` in the core, `KindsOfLight` in the Home Assistant plugin, and the documents. In the Explorer, `PortType` now means input, output or call, while the glossary uses "port type" for state, event, call and stream, so it needs another name | A yes. All tests are run |
| 6 | **A review of the code of 5.2, 5.3 and 4.3** against their specs and our rules. It was built quickly, by a smaller model and without the review that [How we work](../docs/workflow.md#a-building-step) asks for. The checklists of tickets 02 and 03 of 4.3 are not ticked either | A yes |
| 7 | **Tests that went away with the Lamps plugin:** the slider that dims a lamp in the panel, a failed command shown to the user, and what is shown when the plugin does not run | Nothing |
| 8 | **Browser tests that sometimes fail,** `admin` and `explorer-filters`, and then pass when they are run alone | Nothing |
| 9 | **The first load of 3,000 objects takes 3 to 13 seconds,** see [ticket 02 of the Explorer](5.2-explorer/tickets/02-filters-and-search.md) | Nothing |
| 10 | **The owner tries 4.3, 5.2 and 5.3** by hand, with their own home and on a phone | Best after 2 to 4, since they change what is seen |
| 11 | **5.4 Object UI from plugins** | 2 and 10 |

## Steps and parts

A folder here is one part of a step: `5.1` is step 5, part 1. It holds a `spec.md`, which says what is built and how we know that it works, and a folder with the tickets, which are built one at a time.

| Step | Part | Status |
| --- | --- | --- |
| 1 to 3 | Design steps, without tickets. Their results are in [docs](../docs/plan.md#the-steps) | Done |
| 4.1 | [First working slice](#41-first-working-slice) | Done |
| 4.2 | [Switching lamps](#42-switching-lamps) | Done |
| 4.3 | [Devices as the objects](#43-devices-as-the-objects) | Built, waiting for the owner's review |
| 5.1 | [Main frame and admin plugin](#51-main-frame-and-admin-plugin) | Done |
| 5.2 | [The Explorer](#52-the-explorer) | Built, waiting for the owner's checks |
| 5.3 | [The property editor](#53-the-property-editor) | Built, waiting for the owner's review |
| 5.4 | Object UI from plugins | Not started, no spec yet |
| 6 | Flows | Not started, no spec yet |
| 7 | Custom node UI | Not started, no spec yet |

## 5.3 The property editor

Built. The [spec](5.3-property-editor/spec.md) and the tickets were answered by the owner on 2026-12-24, and were built in one go before the owner reviews it, and before 5.4 starts. The panel was then changed several times after the owner's comments, without tickets. The [Explorer design](../docs/explorer.md#the-selected-object) has the result.

| Ticket | Status |
| --- | --- |
| 1 [Configuration in the Core DB](5.3-property-editor/tickets/01-configuration-in-the-core-db.md) | Done (defaults from the type later) |
| 2 [Secret configuration](5.3-property-editor/tickets/02-secret-configuration.md) | Done (logs and history not yet checked) |
| 3 [User tags](5.3-property-editor/tickets/03-user-tags.md) | Done in the Core DB and hub (Explorer part in 6) |
| 4 [Simple checks from the type](5.3-property-editor/tickets/04-simple-checks-from-the-type.md) | Done (required text not built) |
| 5 [The property editor](5.3-property-editor/tickets/05-the-property-editor.md) | Mostly done (owner's error next to a field open) |
| 6 [User tags in the panel](5.3-property-editor/tickets/06-user-tags-in-the-panel.md) | Done |
| 7 [Inputs and calls with controls](5.3-property-editor/tickets/07-inputs-and-calls-with-controls.md) | Mostly done (input refusal next to the input open) |
| 8 [Debug ports, read only](5.3-property-editor/tickets/08-debug-ports-read-only.md) | Done |
| 9 [The whole step in the browser](5.3-property-editor/tickets/09-the-whole-step-in-the-browser.md) | Mostly done (device view and owner refusal open) |
| 10 [Types describe configuration](5.3-property-editor/tickets/10-types-describe-configuration.md) | Done |

## 5.2 The Explorer

Built. The [spec](5.2-explorer/spec.md) and the tickets are approved. Two checks are left for the owner: an object of the home, and the phone.

| Ticket | Status |
| --- | --- |
| 01 [Everything in one table](5.2-explorer/tickets/01-everything-in-one-table.md) | Done |
| 02 [Filters and search](5.2-explorer/tickets/02-filters-and-search.md) | Done |
| 03 [The selected object](5.2-explorer/tickets/03-the-selected-object.md) | Done |
| 04 [Following events and on-demand values](5.2-explorer/tickets/04-following.md) | Done |
| 05 [Links between objects](5.2-explorer/tickets/05-links-between-objects.md) | Done |
| 06 [Search from every view](5.2-explorer/tickets/06-search-from-every-view.md) | Done |
| 07 [Who uses an object](5.2-explorer/tickets/07-who-uses-an-object.md) | Done |
| 08 [Who asks for something](5.2-explorer/tickets/08-who-asks-for-something.md) | Done |
| 09 [What is running](5.2-explorer/tickets/09-what-is-running.md) | Done, keyboard and phone to check |
| 10 [How busy each one is](5.2-explorer/tickets/10-how-busy-each-one-is.md) | Done (benchmark open) |
| 11 [Who uses whose objects](5.2-explorer/tickets/11-who-uses-whose-objects.md) | Done (phone check open) |
| 12 [Both directions](5.2-explorer/tickets/12-both-directions.md) | Done |
| 13 [Inside a program](5.2-explorer/tickets/13-inside-a-program.md) | Done |
| 14 [The path of an object](5.2-explorer/tickets/14-the-path-of-an-object.md) | Done (owner checks open) |

## 5.1 Main frame and admin plugin

Done. [Spec](5.1-main-frame-and-admin/spec.md)

| Ticket | Status |
| --- | --- |
| 01 [Calling an object](5.1-main-frame-and-admin/tickets/01-calling-an-object.md) | Done |
| 02 [Calls with a description](5.1-main-frame-and-admin/tickets/02-calls-with-a-description.md) | Done |
| 03 [Approving from another client](5.1-main-frame-and-admin/tickets/03-approving-from-another-client.md) | Done |
| 04 [Disabling and withdrawing a client](5.1-main-frame-and-admin/tickets/04-disabling-and-withdrawing.md) | Done |
| 05 [The page in a real browser](5.1-main-frame-and-admin/tickets/05-the-page-in-a-real-browser.md) | Done |
| 06 [Templates and one shared connection](5.1-main-frame-and-admin/tickets/06-templates-and-one-connection.md) | Done |
| 07 [The lamps as a plugin](5.1-main-frame-and-admin/tickets/07-the-lamps-as-a-plugin.md) | Done |
| 08 [Editing the UI of a plugin](5.1-main-frame-and-admin/tickets/08-editing-the-ui-of-a-plugin.md) | Done |
| 09 [When the UI of a plugin fails](5.1-main-frame-and-admin/tickets/09-when-the-ui-fails.md) | Done |
| 10 [Disabling a plugin](5.1-main-frame-and-admin/tickets/10-disabling-a-plugin.md) | Done |
| 11 [The frame](5.1-main-frame-and-admin/tickets/11-the-frame.md) | Done |
| 12 [The common look](5.1-main-frame-and-admin/tickets/12-the-common-look.md) | Done |
| 13 [Panels](5.1-main-frame-and-admin/tickets/13-panels.md) | Done |
| 14 [The selected lamp](5.1-main-frame-and-admin/tickets/14-the-selected-lamp.md) | Done |
| 15 [Lamps from every view](5.1-main-frame-and-admin/tickets/15-lamps-from-every-view.md) | Done |
| 16 [The admin plugin](5.1-main-frame-and-admin/tickets/16-the-admin-plugin.md) | Done |

## 4.3 Devices as the objects

Accepted by the project owner, 2026-12-24, with [ADR 0008](../docs/adr/0008-devices-are-the-objects.md). Built: tickets 1 to 6 are done, and the owner's check by hand of ticket 6 is open. The [spec](4.3-devices-as-objects/spec.md) has the decisions.

| Ticket | Status |
| --- | --- |
| 1 [One object for each device](4.3-devices-as-objects/tickets/01-one-object-per-device.md) | Done |
| 2 [Entities are ports of their device](4.3-devices-as-objects/tickets/02-entity-ports-on-the-device.md) | Done |
| 3 [Lights switched on their device](4.3-devices-as-objects/tickets/03-lights-switched-on-the-device.md) | Done, with ticket 2 |
| 4 [Attributes of each entity](4.3-devices-as-objects/tickets/04-attributes-on-the-device.md) | Done, and then removed: attributes are not shown |
| 5 [Remove the lamp overview and the Lamps plugin](4.3-devices-as-objects/tickets/05-remove-the-lamps-plugin.md) | Done |
| 6 [Find a device and switch its light in the Explorer](4.3-devices-as-objects/tickets/06-find-and-switch-in-the-explorer.md) | Done, owner's check by hand open |

## 4.2 Switching lamps

Done. [Spec](4.2-switching-lamps/spec.md)

| Ticket | Status |
| --- | --- |
| 01 [Setting an input](4.2-switching-lamps/tickets/01-setting-an-input.md) | Done |
| 02 [Lamps on and off from the page](4.2-switching-lamps/tickets/02-on-and-off.md) | Done |
| 03 [What went wrong is shown on the lamp](4.2-switching-lamps/tickets/03-failures.md) | Done |
| 04 [Dimming](4.2-switching-lamps/tickets/04-dimming.md) | Done |
| 05 [Lamps that do not respond](4.2-switching-lamps/tickets/05-no-response.md) | Done |

## 4.1 First working slice

Done. [Spec](4.1-first-working-slice/spec.md)

| Ticket | Status |
| --- | --- |
| 01 [Two clients share an object](4.1-first-working-slice/tickets/01-two-clients-share-an-object.md) | Done |
| 02 [The log example](4.1-first-working-slice/tickets/02-the-log-example.md) | Done |
| 03 [Types and definitions](4.1-first-working-slice/tickets/03-types-and-definitions.md) | Done |
| 04 [Live queries](4.1-first-working-slice/tickets/04-live-queries.md) | Done |
| 05 [Lamps from Home Assistant](4.1-first-working-slice/tickets/05-lamps-from-home-assistant.md) | Done |
| 06 [Lamps on a page](4.1-first-working-slice/tickets/06-lamps-on-a-page.md) | Done |
| 07 [Approval](4.1-first-working-slice/tickets/07-approval.md) | Done |
| 08 [Lost connections](4.1-first-working-slice/tickets/08-lost-connections.md) | Done |
| 09 [Faulty plugins](4.1-first-working-slice/tickets/09-faulty-plugins.md) | Done |
| 10 [Everything in Home Assistant](4.1-first-working-slice/tickets/10-everything-in-home-assistant.md) | Done |
| 11 [Changes in Home Assistant](4.1-first-working-slice/tickets/11-changes-in-home-assistant.md) | Done |
| 12 [Slow clients](4.1-first-working-slice/tickets/12-slow-clients.md) | Done |
| 13 [Core DB benchmark](4.1-first-working-slice/tickets/13-core-db-benchmark.md) | Done |
| 14 [Faster answers to new queries](4.1-first-working-slice/tickets/14-faster-new-queries.md) | Done |
| 15 [What the review of the slice found](4.1-first-working-slice/tickets/15-what-the-review-found.md) | Done |
