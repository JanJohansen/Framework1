# 09: After the first trial

**What to build:** what the owner found when using F1 from GitHub Copilot, 2026-12-27. The connection works, and so does what the agent makes.

**Blocked by:** 06, 08

- [x] A script type has notes: a text of several lines about what it does and how it works, beside the short description
- [x] The notes are read and written on the page, and by an agent. Writing them makes no new version
- [x] The notes are in what is exported and imported
- [x] There are instructions for Unsloth among the programs, from its documentation
- [x] The address says that the large window of a script is open, so that a link leads directly to it
- [x] The link that an agent gives to a script type is kept as it is. The owner likes it, and a page of its own for the code is not needed
- [x] The instructions for Unsloth follow the form that the owner sees, 2026-12-27, which differs from its documentation: "Settings", "Apps, MCP & Skills", and the fields "Type", "MCP URL", "Authentication", "HTTP header" and "Access token". It is clear that "HTTP header" is `Authorization` and not `Bearer`, which gave the error 401

**As built:** the notes are in a part of the panel of their own, above the ports, and also in the large window and in the window of the type. An older fault was found and corrected: a panel that was opened on a wide page covered the flow when the page got narrow. The owner tried Unsloth, 2026-12-27: it reached F1, and was refused with 401 since the form was filled in wrongly. It is not known yet whether it connects with the corrected instructions.
