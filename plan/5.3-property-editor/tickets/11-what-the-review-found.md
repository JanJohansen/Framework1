# 11: What the review found

The code of this part was built without the review that ends a part. It was done on 2026-12-24, and this is what it found.

**Blocked by:** all others

**Secrets and rights**

- [x] A field is secret when any of its descriptions says so. A type that described it as an ordinary text made it public
- [x] A secret text is not in the errors, also when the plugin repeats it there
- [x] A plugin cannot change the output `server` of its own object

**Configuration**

- [x] Who follows the configuration gets the default when a value is taken away, and a default that is described later
- [x] A value that no longer fits its description is not given to the plugin, and the error of the object says so
- [x] What is set can be taken away in the Explorer, also a secret. The default then counts again

**Inputs and tags**

- [x] A text shows what somebody else has set, and still keeps what is being typed
- [x] A slider without a step in its type can be set to values between whole numbers when it needs them. One from 0.1 to 3 showed 0.5 as 0.1
- [x] A query for a tag finds the tags of users too, as the design says. `userTags` finds only those
- [x] A user tag can be called `constructor`
