# Words in the UI

**Agreed 2026-12-31.** The owner asked for it 2026-12-31, after "Making it …" was seen where every other program says "Generating".

How F1 writes what people read on its pages: buttons, labels, states, errors and help. The [glossary](../../GLOSSARY.md) says what things are called, and [AGENTS.md](../../AGENTS.md) what holds for code and documents too.

## Technical terms

F1 is a technical tool, and its users are developers and administrators first. The UI uses the established technical terms, such as instance, type, stream, subscribe and default, as the owner decided 2026-12-31. The rule for everything that is written is in [AGENTS.md](../../AGENTS.md#language).

## The usual word

- **Use the word that other programs use for the same thing,** and never a plainer paraphrase. People have learned it already, and can search for it.
- **Look at a well-known program** when in doubt, such as Home Assistant, VS Code or OpenAI's own pages for what has to do with models.
- **One word for one thing** everywhere.

| Write | Not |
| --- | --- |
| Generating | Making it, the sound is being made |
| Transcribing | Writing what you said |
| Processing | Doing something with it. Only when no more exact word fits |
| Loading, loaded, not loaded | In the memory, ready to load |
| Removing noise | The noise is being removed |
| Failed | It did not work |
| Sending, saving, connecting, installing | Any longer form of them |

## How it is written

- **A button says what it does** with a verb, such as "Save voice". It ends with "…" when it asks something first.
- **What is being done is one or two words** in the "-ing" form, in [`ProgressText`](look.md#progress).
- **A state is an adjective,** such as "Installed", "Offline" or "Ready".
- **Sentence case:** "New voice", and not "New Voice".
- **An error says what went wrong and what to do about it,** and keeps the text of the other program when it helps.
- **Help is one short sentence,** and only where the label is not enough.

## What is left

The words of speech and of the view of an agent follow this. The rest of F1 has not been gone through.
