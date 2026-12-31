# 11: What the owner found

**What to build:** what the owner found when speech was tried, 2026-12-31. The generation of speech is good otherwise.

**Blocked by:** None

- [x] The key for sharing speech has no limitation, such as a shortest length
- [x] F1 on the Docker server reaches the computer with the models by its IP address, or it is known and told what prevents it
- [x] The button Hold to talk glows with the volume of the microphone while it is held, so that one sees that it works
- [x] A text that was spoken and is sent to an agent gets an answer, and does not stall
- [x] While a model is loaded or an agent is waited for, it is seen that something is being done. When nothing can be done, it says why
- [x] It is known which size of Pocket TTS is used. The owner wants the one with 100 million parameters, and finds that it sounds like the one with 18 million

**As built:**

- **The agent did get the text.** Unsloth Studio had no model loaded, and loads one by request only for whoever has a key. It refused after 0.2 seconds, and the agent stopped. The reason was only a line in the conversation, since the page did not read the problem of an agent. It is now above the conversation. The owner makes a key in Unsloth and sets it in Admin, under Configuration, or loads the model first.
- **The memory of the graphics card** can be the next thing: VoxCPM2 and OmniVoice had 16 of its 24 GB at the same time, and a model of 20 GB for agents does not fit beside them. They are unloaded after 10 minutes without use.
- **The Docker server:** the PC listens on all addresses, its firewall lets Bun in, and it answers on its own address in the home network. No connection from the server was seen in 50 seconds. F1 said the same about every cause, and now says which it is. An address without a port led to port 80, and now gets 4310.
- **Pocket TTS** had 100 million parameters already, but in 8 bits. It is now the version with 32 bits, and has to be installed again on the page.
- **Both the language model and the voices of the PC work** from the other computer, as the owner confirmed 2026-12-31. The owner does not know what changed. The likely cause for the voices is the address without a port, which was corrected the same day.
