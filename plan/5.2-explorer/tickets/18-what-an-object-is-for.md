# 18: What an object is for

**What to build:** the Explorer says in a few words what an object does and how it is used, as the owner asked for, 2027-01-01.

**Blocked by:** None

- [x] The description is at the top of the object, and not only in the tab About
- [x] An object without a description of its own shows that of its type
- [x] It is known which types have no description, and they get one

## What was found

Every object type that is defined in the code has a description. Two value types of `speech` and one of `audio` had none, and got one. In the apps of the tests, no object is without one now. The Explorer only showed the description of the object itself, which few objects have.
