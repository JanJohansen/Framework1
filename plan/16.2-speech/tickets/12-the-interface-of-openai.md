# 12: The interface of OpenAI

**What to build:** speech is served and used through the interface that OpenAI has for speech, if that is what other programs use, so that F1 and other programs can use each other's models. The owner asked for it 2026-12-31.

**Blocked by:** None. The design was agreed 2026-12-31. Using the models of programs that are not F1 waits for [model providers](../../14.1-the-orchestrator/tickets/28-model-providers.md), so that an address and a key are not set in yet another place

- [x] It is known what the standard is, and what of F1 does not fit in it, such as voices, styles and what has changed
- [x] Other programs can use the models of F1
- [x] Another F1 is asked through the same interface
- [ ] F1 can use the models of other programs. Put off by the owner, 2027-01-02
- [x] The owner has tried it: Home 1 on the server uses the voices and the models of the PC through it, 2027-01-01. A program that is not F1 has not been tried

**As built:** both computers need this version of F1, since the requests for speaking and hearing before it are gone. An older one is told so.
