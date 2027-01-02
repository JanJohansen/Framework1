# Access control

**A proposal, 2027-01-02, and nothing of it is agreed or built.** The owner asked for an overview of how access is controlled today and what it could be, before the [roles](roles.md) are built. "Today" is read from the code.

Access control answers one question: may this **client** do this **operation** on this **object**? An access control list (ACL) is one way to answer it: each object has a list of who may do what.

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

There are two levels, administrators and everybody else. **There is no guest today.**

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

## What it could be

### Three operations

All that a client does to the object of somebody else is one of three operations. They are the same for every object type.

| Operation | Contains |
| --- | --- |
| **Read** | Get, subscribe, queries, history, and streams from an output |
| **Use** | Inputs, calls, and streams to an input |
| **Change** | Configuration, user tags and recording, and calls that are declared for developers, such as `deploy` |

What only administrators do, such as approving clients, stays apart: those calls are declared for administrators, and no rule opens them.

### Three models

| | A. Roles | B. Roles, and a lowest role on an object | C. Access control lists |
| --- | --- | --- | --- |
| Rule | The role of the client and the declaration of the type decide | As A. An object can also say the lowest role for read, use and change | Each object, room, tag or type has a list of clients, groups or roles, with the operations of each |
| Example | Guests have no Flows | Only developers use the freezer. Only administrators read the camera in the bedroom | The tablet in the guest room uses only the lamps of that room |
| Cannot | Restrict one object | Distinguish two clients with the same role | |
| Set up | One choice for each client | As A, and a choice on the few objects that need it | Lists that somebody must maintain |
| To understand why something is refused | Simple | Simple: one role is compared with one other | Needs a page that explains it, since several rules can apply |
| Work in the hub | Small | Small for use and change, large for read | The largest |

The user tag `protected` is already the rule "use: developer" of model B, for one operation.

**B is suggested, in stages,** and built so that C can be added.

| Stage | What is built | When |
| --- | --- | --- |
| 1 | The roles, and `protected` for use. It is what [17.3](../../plan/17.3-roles/spec.md) already contains. All checks go through one function in the hub, `mayDo(client, operation, address)` | Now |
| 2 | The lowest role for **read** on an object, such as a camera or the log | After stage 1, as a part of its own |
| 3 | Lists with single clients and groups of clients | When two clients with the same role need different access |

### For an object and not for each port

The rule is suggested to hold for the whole object, while a type can still declare a role for a single call, as today.

- A subscriber to an object gets the same patch as all others. With a rule for each port, the hub must filter every patch for every client.
- A device is one object, so "the freezer" and "the camera" are what somebody wants to restrict.
- **The exception is the log,** which is the output `log` of `f1/app`. Every page needs that object, so either the log gets an object of its own, or a type can declare a role for an output as it does for a call.

### Links

A link acts on behalf of its owner, so it is checked as if its owner did the same thing.

| Owner of the link | May link to |
| --- | --- |
| An installed plugin, such as `flow` | Inputs, and calls that are not for administrators |
| A client that is a developer or an administrator now | The same |
| A guest | What a guest may use |

- **It holds for inputs and streams, and not only for calls.** A guest could otherwise make a link to a protected object and control it that way.
- **It is checked when the link carries,** and again when the role or the object changes. Nothing is saved about who created it.
- **A flow goes on working when its author gets a lower role,** since the plugin `flow` owns its links. Who may deploy a flow is checked by the call `deploy`.
- **A link to a call for administrators stays impossible** for everybody.
- **A guest can start a flow that uses a protected object,** such as with a button on a dashboard. Whoever made the flow has decided that.

### What read access costs

Stage 2 is the large one. Each of these must be checked, or the object is seen another way:

- Get, subscribe, history and streams.
- Queries, which must leave the object out, and add or remove it when a rule or a role changes.
- Subscriptions that are already open when a client loses its access.
- Links owned by the client, which could copy the value to an object of its own.
- What others tell about the object: flows, notifications, the log, and scripts that publish its value.

The last one cannot be closed completely. A plugin that reads the object can show its value elsewhere.

### What it does not protect against

- **Plugins and scripts.** They run on the computer with access to its files. A rule for a plugin prevents mistakes, and not somebody who means harm. That needs [a fence](../research/fencing-agents.md) held by the operating system.
- **Whoever uses an approved browser.** The role belongs to the browser until people can log in.
- **The network.** Without HTTPS, somebody who listens can copy the secret of a client.

### AI agents

The levels of the plugin `mcp` stay, since Make and Run are finer than the roles. The client of an agent can be a developer instead of an administrator, and the hub then refuses more by itself.

## To decide

| # | Question | Suggested answer |
| --- | --- | --- |
| 1 | Which model? | B in stages, with stage 1 now |
| 2 | Is read access a part of the roles, or a part of its own afterwards? | Afterwards. Until then, a guest can read everything with a program, and the page leaves it out |
| 3 | Does a rule hold for an object or for each port? | For an object. A type can declare a role for a call |
| 4 | Is a link checked as its owner, for inputs, calls and streams? | Yes, as [above](#links) |
| 5 | Who marks an object as protected? | Developers and administrators, as the roles already say |
| 6 | Do clients that are not administrators lose the pages that they can only look at today? | Yes, they become guests, as the [table of the roles](roles.md#three-roles) says |
