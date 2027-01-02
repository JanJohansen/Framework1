# 03: Reading follows the rules

**What to build:** an object that a role has None on does not exist for its clients. The roles that F1 comes with do not use None yet. The owner wants it there to try out, 2027-01-02.

**Blocked by:** 02

- [ ] Get, subscribe, history and streams from an output answer as if the object did not exist
- [ ] Queries leave it out, also their number of matches
- [ ] Open subscriptions, queries and streams follow when a role, the role of the client, or the types or tags of the object change
- [ ] A link whose owner may not read the object carries nothing from it
- [ ] What every client needs can always be read: its own client object and role, the types, and `f1/app`
- [ ] The log of F1 is an object of its own, so that a rule can hide it
- [ ] A page that shows an object that disappears says so, and does not fail
- [ ] A role without None costs a query nothing more, and the benchmark shows it
