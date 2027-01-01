# 21: No error that is none in the log

**What to build:** the log does not mark what is no error as `stderr`, such as `Loading weights: 49%` when a model is loaded.

**Blocked by:** None

Found by the owner on the PC, 2027-01-01. The program in Python sent all that its libraries write to `stderr`. The models were not loaded by the restart, and not downloaded: they were loaded from the disk when speech was first used after it.

- [x] What the libraries write is in the log as `stdout`
- [x] A request that fails is there as `stderr`, with where it failed, and so is a program that ends by itself
- [x] The bars of progress are not in the log. The page shows the state of the model
- [x] The [guide](../../../docs/plugin-guide.md#programs-of-its-own) says it for other plugins
