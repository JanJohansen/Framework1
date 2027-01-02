# Access control

**Agreed and built 2027-01-02.** The [spec](../../plan/17.3-roles/spec.md) has the tickets, and [the roles](roles.md) says what each role for people may do. "Before the roles" is how access was controlled until then, and is kept since it explains the choices.

In short: **a client has a role. A role has rules, mostly for object types, which say how much its clients may do. An object has neither.** The hub checks the rules.

## Before the roles

### Who

F1 knows clients, and not people. A browser, a device, a plugin and an external AI agent are each an instance of `client@1`.

| Client | What gives it access | Rights |
| --- | --- | --- |
| Waiting, refused or disabled | Nothing | None |
| Approved | An administrator has approved it | Everything that is not for administrators |
| Administrator | The output `administrator` of its object | Everything, except acting as the owner of the objects of others |
| Installed plugin | An administrator has added it, or the app has approved it | As an approved client. Its process can also use the files and the network of the computer |
| External AI agent | A key for the plugin `mcp` | Its client is an administrator, and the plugin limits it to a level: Look, Make, Control or Run |

There were only administrators and everybody else.

### What

| Operation | Who may | Where it is checked |
| --- | --- | --- |
| Read objects, queries and history, and subscribe | Every approved client | Not checked |
| Open a stream, such as a camera, a microphone or the log of F1 | Every approved client | Not checked |
| Set an input, such as turning on a lamp | Every approved client | Not checked |
| Make a call | Every approved client, unless the call has `forAdministrators` | The hub |
| Change configuration, user tags and recording | Administrators | The hub |
| Announce objects, and change them | The owner of the object | The Core DB |
| Create a link | Every approved client, as an object of its own | Only that its owner is not disabled or uninstalled, when it carries |
| Link to a call with `forAdministrators` | Nobody | The hub |
| Read a secret, such as a token | The owner of the object | The Core DB |
| Control an object with the user tag `protected` | Everybody but AI agents | The plugins `mcp` and `flow`, and not the hub |
| Get a notification | Its roles: everybody, or administrators | The page. The hub checks the notification log and who closes one |

### On the page

A browser that is not an administrator has all pages except the Explorer. It sees Flows, History, Speech, Audio, Video and Admin, and can use what is there, such as a camera, but not change flows, settings or what is recorded.

### What was missing

- **Nothing can be kept from being read.** A tablet in the guest room can read the log and open every camera.
- **Nothing lies between using a lamp and administrating F1.**
- **A single object cannot be restricted** for people, only for agents.
- **The checks are in several places,** each with its own condition.

## Terms

| Term | What it is | Where it is stored |
| --- | --- | --- |
| **Role** | What a client is, such as guest. A client has one role | On the client, in the output `role` of `client@1` |
| **Access level** | How much somebody may do with an object: none, read, use, change or administer | Nowhere by itself. It is what a rule gives |
| **Access rule** | "Objects of this type: this access level" | On the role |
| **Owner** | The client that announced the object, and keeps it up to date | On every object, in `owner` |

**An object has no role, and no list of who may use it.** It has its types and tags, and the rules of a role refer to them.

**The owner is on every object, links included.** It is the field `owner`, queries can find objects by it, the Explorer shows it, and the ID begins with it: `flow/…` belongs to the plugin `flow`. What is not stored is the author: which browser deployed the flow.

## Roles with access rules

### A role is an object

A role is an instance of the object type `role@1`, such as `role/guest`. F1 owns it. Administrators add, change and remove roles in Admin.

| Part of a role | Example |
| --- | --- |
| Name | Guest |
| Base level, for everything that no rule mentions | Use |
| Rules for object types | `flow.flow@1`: None |
| Rules for tags, with or without a value | `room` = `Guest room`: Use |
| Rules for single objects, as exceptions | `home-assistant/hall-lamp`: Use |
| Follows links | No. See [below](#the-tag-protected) |

**The pages in the menu follow from the same rules,** as the owner suggested. The page of a plugin belongs to the plugin, and the plugin is an object, such as `plugin/flow`. A page is in the menu when the role has Use on that object:

| Level on `plugin/history` | What happens |
| --- | --- |
| Use | The page History is in the menu |
| Read | The page is not there, and its address says so. The UI of the plugin is still loaded, so a saved view on a dashboard works |

Single dashboards work in the same way, since each is an instance of `dashboard.board@1`. A rule for the object or for a tag decides which of them a role sees.

### Access levels

Each level includes those before it.

| Level | Allows |
| --- | --- |
| None | Nothing. The object is not in queries either |
| Read | Get, subscribe, history, and streams from an output |
| Use | Also inputs, ordinary calls, and streams to an input |
| Change | Also configuration, user tags, recording, and calls such as `deploy` |
| Administer | Also calls such as `approve` for a client and `setDisabled` for a plugin |

**An object type declares the level that a call needs,** and not a role, since a plugin cannot know which roles there are. A call that declares nothing needs Use. `forAdministrators`, from before there were roles, means Administer, so no older plugin is opened by mistake.

### How the hub decides

The hub and the page use the same function, `accessOf(rules, object)` in `framework/protocol/src/access.ts`. The hub compares its answer with the level that the operation needs:

1. A rule for the single object decides, if there is one.
2. Otherwise all rules for its types and tags that match count, and the **lowest** level decides.
3. Otherwise the base level of the role.

The owner of an object always has full access to it. A rule for a type holds for all its versions, so `lamp@2` is not open because the rule says `lamp@1`.

### The roles that F1 comes with

| Role | Base level | Rules |
| --- | --- | --- |
| Guest | Use | `plugin@1`: Read. `plugin/dashboard` and `plugin/notifications`: Use. Tag `protected`: Read |
| Developer | Change | `plugin@1`: Use. `client@1`, `plugin-configuration@1`, `backup@1`, `role@1` and `mcp.agent@1`: Read. `flow/engine`: Change, since it is also a `plugin-configuration@1` |
| Administrator | Administer | None. It cannot be changed or removed, so that nobody is locked out |
| Plugin, for installed plugins | Use | None |
| Agent, for external AI agents, and for [agent definitions with tools](talking.md#the-client-of-a-definition) | Change | `client@1`, `plugin@1`, `plugin-configuration@1`, `backup@1`, `role@1`, `mcp.agent@1` and the types of the orchestrator and the model providers: Read. `orchestrator.member@1`: Use. Tag `protected`: Read. Follows links |

- **The app brings the rules that name its plugins,** such as `plugin/dashboard`, in `access` of the app, beside its list of approved plugins. Core depends on no plugin.
- **Guests cannot change flows,** since `deploy` and the like need Change. No rule is necessary for it.
- **A new plugin is hidden from guests** until somebody adds a rule for it.

### A role for one client or person

"Guest room tablet" is a role with one client:

| Rule | Level |
| --- | --- |
| Base level | Read |
| Tag `room` with the value `Guest room` | Use |
| Tag `protected` | Read |

A protected lamp in that room matches both tags, and the lowest level decides: Read. New lamps in the room are included by themselves. Lists of clients on each object are then not needed.

When people can log in, a user gets a role in the same way, and the rules stay the same.

### One mechanism instead of several

| Before | Now |
| --- | --- |
| The output `administrator` of a client | The role Administrator |
| `forAdministrators` on a call | The level Administer, or Change for most of them |
| The hub's own check of configuration, user tags and recording | The level Change |
| The tag `protected`, checked by the plugins `mcp` and `flow` | An ordinary rule for a tag, checked by the hub |
| `isForAdministrators` on the page of a plugin | The level on the object of the plugin |
| The client of an AI agent is an administrator | It has the role Agent |

**The levels of AI agents, Look, Make, Control and Run, stay in the plugin `mcp`.** They decide which tools an agent has, such as drafts without deploying, and are finer than the access levels.

### The tag protected

`protected` is a user tag on an object, such as the plug of a freezer. Its value does not matter. It says something about the **object**, while a role says something about the **client**.

Before the roles it had one effect: an external AI agent could read the object, but neither control it nor put it in a flow. For people it did nothing. The word was written in the code of the SDK, and two plugins checked it.

| What it did | As a rule |
| --- | --- |
| An agent cannot control the object | The rule "tag `protected`: Read" in the role Agent |
| Nothing for guests | The same rule in the role Guest |
| An agent cannot control something that leads to the object through links, such as a button in a flow that turns off the freezer | The setting **Follows links** of the role: using an object also needs Use on everything that links lead to from it |

**`protected` is therefore no mechanism of its own.** The code no longer knows the word. F1 comes with the two rules above, so objects that had the tag before stay protected, and an administrator can change or remove the rules, or use another tag.

Follows links is a setting and not always on, since a guest may press a button on a dashboard that starts a flow. It is checked when an object is used, and when a flow is deployed.

### Links

Agreed by the owner, 2027-01-02: a link is checked as if its owner did the same thing, for inputs, calls and streams.

- It follows from `owner` on the link, and nothing new is stored.
- The link of a flow has the plugin `flow` as its owner, and therefore the role Plugin. It has Use, which is enough for inputs and ordinary calls. To send to an agent needs Change, so the app adds the rule `orchestrator.member@1`: Change. A guest who makes a link has the role Guest for it too.
- It is checked again when a role, or the types or tags of the object, change.
- No link can make a call that needs Administer.

### What it costs

The Core DB must stay fast, as the owner has said, so this decides which solution is chosen. The letters are those of the [Core DB](core-db.md): t is the types and tags of one object, s the subscribers, c the candidates of a query, m its matches, and n all objects.

**`accessOf(role, object)` is O(t).** It looks up the object, then each of its types and tags, in a map that the role has. It depends neither on the number of objects nor on the number of rules. Nothing is kept for each object.

| Operation | Before | With rules |
| --- | --- | --- |
| A new value from a plugin is distributed | O(d + s) | **The same.** Nothing is checked |
| A link carries a value | O(1) | The same. The access is checked when the route is found, which is kept |
| Set an input, or make a call | O(1) | O(t) |
| Change configuration, tags or recording | O(t + q + s) | The same |
| Subscribe to an object, or open a stream | O(d) | O(d + t), once |
| Get or subscribe to a query | O(c) | O(c + m × t), and O(c) for a role that has nothing with None |
| The types or tags of an object change | O(t + q + s) | The same, and t for each role that subscribes |
| A role changes | | The open subscriptions and queries of its clients are checked again. Rare |
| An agent uses an object, with Follows links | The links that are reached | The same, and only for agents |
| Memory | | The rules. Nothing for each object, client or query |

| | Rules on roles | Lists on objects |
| --- | --- | --- |
| Memory | O(rules), perhaps 50 | O(n × entries) |
| A new object | Is covered by its type and tags | Needs a list |
| Give a client access to a whole room | One rule | One change for each object in it |
| One check | O(t) | O(1) |

Lists would save a few lookups when something is used, and cost memory and maintenance for every object. Rules for types and tags are therefore chosen.

These are calculated from how the code works. The [benchmark](../../framework/core-db/benchmark/results.md) has what the Core DB costs before and after. The Core DB itself does not know about access: the check is in the hub, which reads the object anyway when it is used.

Measured through the hub on the computer of the owner, 2027-01-02, with 1,000 objects, and the same before and after within what the measurements vary: 1,000 values to a subscriber take about 190 ms, a query with 1,000 matches about 2 ms, and 1,000 gets about 19 ms.

### Plugins that change the objects of others

A plugin cannot change the configuration, user tags or recording of an object that it does not own. No case was found in F1 that needs it, so the role Plugin has Use, which is what plugins could do before.

| Case | Works with Use? |
| --- | --- |
| A flow turns on a lamp, or makes an ordinary call | Yes |
| A plugin changes its own objects, such as a flow that gets a new name | Yes, as the owner |
| A flow sends a text to an agent, [17.4](../../plan/17.4-agents-in-flows/spec.md) | With the rule for `orchestrator.member@1` |
| A harness gets a [connection to the models](model-providers.md#the-proxy) | With the rule for `model-providers.proxy@1` |
| [Scripts that modify objects](../../plan/12.1-notifications/tickets/10-scripts-that-modify-objects.md), which is planned | Yes, since it is agreed that they only set inputs and make ordinary calls |
| A plugin that sorts all devices by adding tags, such as `floor` | No |
| A plugin that sets the configuration of devices, such as a calibration | No, unless the device has an input for it |
| A plugin that chooses what is recorded, such as by how full the disk is | No |

The last three are made up. When one is wanted, an administrator adds a rule in the role Plugin for just that type.

**A developer may do all three,** since the role Developer has Change. What counts is which client asks:

| Who asks | Role | Tags all devices by floor |
| --- | --- | --- |
| A developer, in the Explorer | Developer | Allowed |
| The page of a plugin, open in the browser of a developer | Developer, since the page uses the connection of the browser | Allowed |
| The server process of a plugin, by itself | Plugin | Refused |

### The editor

Administrators edit roles in Admin, under Roles, such as `#/admin/roles/guest`. A change holds at once:

- A list of roles, where one can be added, copied, renamed and removed. One that a client has cannot be removed.
- The base level, and the rules. Types, tags and objects are chosen from those that exist.
- **Who may use this object?** In the Explorer, an object shows the level of each role, and which rule decided it. Without this, it is hard to see why something is refused.

### Reading

Reading is enforced from the first version, and the editor offers None. The roles that F1 comes with do not use it, so nothing is hidden before an administrator makes a rule for it.

- **An object with None does not exist for the client,** and the answer is `not-found`.
- **What every client needs can always be read:** its own client object and role, the types, and `f1/app`.
- **The log of F1 is an object of its own,** `f1/log`, so that a rule can hide it. It was an output of `f1/app` before.

### Which level the calls need

A call that is not here needs Use.

| Plugin | Change | Administer |
| --- | --- | --- |
| F1 itself | Fetching history again, and deleting it | Clients, roles, plugins, backups and new versions |
| Flow | Everything that makes, changes, deploys, restarts or removes flows and script types, also as a tool for agents | |
| Dashboard | Everything that makes, changes or removes dashboards | |
| History | None. Saving a view needs Use, and guests do not have the page | |
| Speech | Voices, snippets, recordings, and installing models | |
| Audio | Speaker groups, players, push to talk, files, and the list of folders | |
| Agents | Everything that controls agents, teams, tasks, projects and definitions | |
| MCP | | Adding an agent |

### When something is refused

- **The text says what was needed and why:** "This needs the access level Use to "Siren". The role Guest has Read, because of the tag “protected”".
- **The page knows it before.** `useAccess` of the [SDK](framework-sdk.md#what-the-browser-may-do) has the rules of the browser, so a page leaves out or disables what would be refused. A card on a dashboard shows the values of the object, and why it has no controls.

### What was chosen when it was built

- **A built-in role that nobody has changed follows the version of F1** and of the app. One that an administrator has changed keeps its rules. Built-in roles cannot be removed.
- **Waiting clients are approved as guests** unless another role is chosen.
- **When F1 gets the roles,** the client of an external AI agent gets the role Agent, other administrators stay administrators, installed plugins get the role Plugin, and all others become guests. Administrators get one notification with their names.
- **`administrator`, `setAdministrator` and the argument of `approve` remain** on `client@1` for older programs. They say and set the role Administrator.
- **Refused objects are asked for with a call,** `refusedObjects` of `f1/roles`. The plugin Flow uses it before an agent saves or deploys a flow graph.

### What it does not solve

- **Plugins and scripts** run on the computer with access to its files. Rules for them prevent mistakes, and not harm. That needs [a fence](../research/fencing-agents.md) held by the operating system.
- **Copies.** A flow or plugin that may read a value can show it elsewhere.
- **IDs in lists that F1 makes.** What is recorded, what a client subscribes to, and the ends of a link can mention the ID of an object that a role has None on. Its name and its values are not there.
- **The pages of a browser.** A rule on a flow or a dashboard says who may change it. What is shown on a dashboard follows the rules of each object on it.
- **The network.** Without HTTPS, somebody who listens can copy the secret of a client.

## Agreed

By the owner, 2027-01-02:

- Roles are objects that administrators define, with rules for object types, tags and single objects.
- The lowest level decides when several rules for types and tags match.
- A link is checked as its owner.
- The editor for roles is in the first version.
- Clients that are not administrators become guests.
- The tag `protected` becomes an ordinary rule, and a role has the setting Follows links.
- Plugins begin with Use, which is the access that they have today.
- Reading is supported from the first version, and not used by the roles that F1 comes with, so that the owner can try it with rules of their own.

The reasons for the choice are in [decision 0019](../decisions/0019-a-role-has-access-rules-for-types-and-tags.md).
