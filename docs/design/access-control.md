# Access control

**A proposal, 2027-01-02. Only the part about [links](#links) is agreed, and nothing is built.** The owner asked for an overview of how access is controlled today and what it could be, before the [roles](roles.md) are built. "Today" is read from the code.

In short: **a client has a role. A role has rules, mostly for object types, which say how much its clients may do. An object has neither.** The hub checks the rules.

## Today

### Who

F1 knows clients, and not people. A browser, a device, a plugin and an external AI agent are each an instance of `client@1`.

| Client | What gives it access | Rights |
| --- | --- | --- |
| Waiting, refused or disabled | Nothing | None |
| Approved | An administrator has approved it | Everything that is not for administrators |
| Administrator | The output `administrator` of its object | Everything, except acting as the owner of the objects of others |
| Installed plugin | An administrator has added it, or the app has approved it | As an approved client. Its process can also use the files and the network of the computer |
| External AI agent | A key for the plugin `mcp` | Its client is an administrator, and the plugin limits it to a level: Look, Make, Control or Run |

There are only administrators and everybody else. **There is no guest today.**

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

### What is missing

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

**An object has no role, and no list of who may use it.** It has its types and tags, as today, and the rules of a role refer to them.

**The owner is on every object today, links included.** It is the field `owner`, queries can find objects by it, the Explorer shows it, and the ID begins with it: `flow/…` belongs to the plugin `flow`. What is not stored is the author: which browser deployed the flow.

## Proposal: roles with access rules

### A role is an object

A role is an instance of a new object type, `role@1`, such as `role/guest`. F1 owns it. Administrators add, change and remove roles in Admin.

| Part of a role | Example |
| --- | --- |
| Name | Guest |
| Base level, for everything that no rule mentions | Use |
| Rules for object types | `flow.flow@1`: None |
| Rules for tags, with or without a value | `protected`: Read |
| Rules for single objects, as exceptions | `home-assistant/hall-lamp`: Use |
| Pages in the menu | Dashboards, Notifications |

Pages are only what the menu shows. The hub enforces the rest.

### Access levels

Each level includes those before it.

| Level | Allows |
| --- | --- |
| None | Nothing. The object is not in queries either |
| Read | Get, subscribe, history, and streams from an output |
| Use | Also inputs, ordinary calls, and streams to an input |
| Change | Also configuration, user tags, recording, and calls such as `deploy` |
| Administer | Also calls such as `approve` for a client and `setDisabled` for a plugin |

**An object type declares the level that a call needs,** and not a role, since a plugin cannot know which roles there are. A call that declares nothing needs Use. `forAdministrators`, which exists today, means Administer, so no older plugin is opened by mistake.

### How the hub decides

The hub has one function, `accessOf(role, object)`, and compares its answer with the level that the operation needs:

1. A rule for the single object decides, if there is one.
2. Otherwise all rules for its types and tags that match count, and the **lowest** level decides.
3. Otherwise the base level of the role.

The owner of an object always has full access to it. A rule for a type holds for all its versions, so `lamp@2` is not open because the rule says `lamp@1`.

### The roles that F1 comes with

| Role | Base level | Rules |
| --- | --- | --- |
| Guest | Use | `protected`: Read |
| Developer | Change | `client@1`, `plugin@1`, `plugin-configuration@1`, `role@1`: Read |
| Administrator | Administer | None. It cannot be changed or removed, so that nobody is locked out |
| Plugin, for installed plugins | Change | `client@1`, `plugin@1`, `role@1`: Read |

Guests cannot change flows, since `deploy` and the like need Change. No rule is necessary for it.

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

| Today | Then |
| --- | --- |
| The output `administrator` of a client | The role Administrator |
| `forAdministrators` on a call | The level Administer, or Change for most of them |
| The hub's own check of configuration, user tags and recording | The level Change |
| The tag `protected`, checked by the plugins `mcp` and `flow` | A rule in the roles of guests and of AI agents, checked by the hub |
| The client of an AI agent is an administrator | It has a role Agent, with Change, and `protected`: Read |

The tag `protected` stays as a tag. What it means for somebody is in their role.

Two checks of AI agents cannot become rules, and stay in the plugins:

- **Protected objects behind links.** An agent is also refused an unprotected object when links lead from it to a protected one. That is a search through links, and not a property of the object. Guests are allowed this, such as with a button on a dashboard that starts a flow.
- **The levels Look, Make, Control and Run** decide which tools an agent has, such as drafts without deploying. They are finer than the access levels.

### Links

Agreed by the owner, 2027-01-02: a link is checked as if its owner did the same thing, for inputs, calls and streams.

- It follows from `owner` on the link, and nothing new is stored.
- The link of a flow has the plugin `flow` as its owner, and therefore the role Plugin. A guest who makes a link has the role Guest for it too.
- It is checked again when a role, or the types or tags of the object, change.
- No link can make a call that needs Administer.

### What it costs

"Small" and "large" in the first version of this document meant **how much code in the hub must be changed**, and not memory or the work of maintaining rules.

| | Use, Change and Administer | Read |
| --- | --- | --- |
| Where it is checked | Where a message is handled, in about four places that mostly have a check already | Get, subscribe, history, streams, queries, and subscriptions that are already open |
| Why | One question, answered once | A query gives the same result to all subscribers today. It must be computed for each role that subscribes, and a subscription must end when access is lost |
| While F1 runs | One lookup for each message | One lookup for each subscription, and again when rules, types or tags change. Not for each patch, since a rule holds for the whole object |
| Memory | The level for each pair of role and object, if it is kept | Also the results of open queries for each role |

Nothing of this has been measured. The Core DB stores roles as ordinary objects, and does not need to know about access. Maintaining rules is little work as long as they are about types and tags.

**Read can therefore come as a second stage.** The rules are the same, and the levels None and Read are then also enforced for reading. Until then, the page hides what has the level None, and a program could still read it.

### What it does not solve

- **Plugins and scripts** run on the computer with access to its files. Rules for them prevent mistakes, and not harm. That needs [a fence](../research/fencing-agents.md) held by the operating system.
- **The log of F1** is the output `log` of `f1/app`, an object that every page needs. It must become an object of its own before a rule can hide it.
- **Copies.** A flow or plugin that may read a value can show it elsewhere.
- **The network.** Without HTTPS, somebody who listens can copy the secret of a client.

## To decide

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | Are roles objects that administrators define, with rules for object types, tags and single objects? | Yes |
| 2 | Does the lowest level decide when several rules for types and tags match? | Yes. A mistake then closes something, and does not open it |
| 3 | Does `protected` become a rule in the roles? | Yes. The two checks of agents that are named above stay |
| 4 | May a plugin change the configuration and tags of the objects of others? It cannot today, and would with the role Plugin | Yes, for simplicity, since it can already use the files of the computer. Otherwise the role needs an exception |
| 5 | What is in the first version? | Roles, rules, and the levels Use, Change and Administer. Reading, and an editor for rules in Admin, come after that |
| 6 | Do clients that are not administrators become guests, and lose the pages that they can only look at today? | Yes |

Links are agreed. When the rest is, it replaces what the [design of the roles](roles.md) says about calls and protected objects, and the [tickets](../../plan/17.3-roles/spec.md) are written again.
