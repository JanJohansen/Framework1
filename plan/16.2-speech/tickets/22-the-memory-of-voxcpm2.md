# 22: The memory of VoxCPM2

**What to build:** VoxCPM2 uses no more of the computer's memory than it needs. The owner saw 2027-01-02 that VS Code, in whose terminal F1 runs, used 25 GB. 15.6 GB was the program with VoxCPM2, which had reserved 20.8 GB, for a model that takes about 7 GB of the graphics card.

**Blocked by:** None

- [x] It is known what the memory is used for
- [x] The program with VoxCPM2 uses clearly less after the model has been loaded and has spoken, or it is written down why it cannot
- [x] It speaks as fast as before
- [ ] The owner has heard that it sounds as before, and seen that it uses less

**What was found:** the package makes the model with weights of 32 bits before it reads the real ones, and the memory allocator of PyTorch kept what was freed. With a setting for the allocator, the program uses 2.2 GB instead of 10.7 after it has spoken, and has reserved 10.3 GB instead of 22.4. It still needs 11.5 GB for some seconds while it is loaded. The numbers are in the [research](../../../docs/research/speech-models.md#through-the-plugin).

It is no leak. The memory did not grow, and all of it was given back when the model had not been used for 10 minutes.
