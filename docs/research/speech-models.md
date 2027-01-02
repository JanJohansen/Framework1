# Speech models

Which languages the speech models of the owner know, and what they need, for [speech](../design/speech.md). Read on the web 2026-12-29, and tried on the computer of the owner 2026-12-31.

## What the makers say

| | Parakeet-TDT 0.6B | OmniVoice | Pocket TTS |
| --- | --- | --- | --- |
| Does | Speech to text | Text to speech | Text to speech |
| Languages | v2 only English. v3 has 25 European ones, with Danish | More than 600. Danish is in [its list](https://github.com/k2-fsa/OmniVoice/blob/HEAD/docs/languages.md) | [English, French, German, Portuguese, Italian, Spanish and Dutch](https://github.com/kyutai-labs/pocket-tts) |
| Runs on | Processor or graphics card. There are int8 versions of v2 and v3 for sherpa-onnx | Graphics card, with Python and PyTorch | Processor. With Python, or as a program without it, also for Windows and Linux |
| Licence | CC-BY 4.0 | The code is Apache 2.0. The model itself is **CC-BY-NC, so not for commercial use** | CC-BY 4.0. The voices have licences of their own |

Other sources: [Parakeet v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2), [the paper about v3](https://arxiv.org/html/2509.14128v2) and [a comparison of the two](https://spokenly.app/blog/parakeet-models).

[VoxCPM2](https://github.com/OpenBMB/VoxCPM) speaks 30 languages with Danish, on a graphics card. Its code and model are Apache 2.0. DPDFNet removes noise on the processor and is Apache 2.0.

## The trial

On Windows 11 with an RTX 4090, 2026-12-31. "Real time" is how long it takes to make a second of sound, so less than 1 is fast enough. The words that are wrong are those that Parakeet v3 heard differently, in one sentence of 25 words, so it says that the speech can be understood and not how it sounds. Nobody has listened yet.

| | VoxCPM2 | OmniVoice |
| --- | --- | --- |
| Packages | voxcpm 2.0.3, PyTorch 2.11 for CUDA 12.8, triton-windows 3.6 | omnivoice 0.2.1, PyTorch 2.8 for CUDA 12.8 |
| Memory on the graphics card | 7.2 GB | 4.3 GB |
| Loading | 196 s the first time, while it is compiled, and then 29 s. 17 s without compiling | 9 s |
| Real time | 0.32 to 0.40. **2.3 without compiling,** which is too slow | 0.25 to 0.35. A short sentence takes 2 s too |
| First sound | After 0.2 s, since it comes in pieces | When all is made |
| Words wrong, English | 0 % | 0 % |
| Words wrong, Danish | 9 % | 5 % |

| On the processor, with 4 threads | |
| --- | --- |
| Parakeet v2 | Loads in 2.2 s, takes 676 MB, and hears 7.4 s of speech in 0.45 s |
| Parakeet v3 | Hears 6 to 8 s of speech in 0.3 to 0.5 s |
| DPDFNet | Cleans 7.4 s in 1.7 s, with its start. Silence became completely silent |

### The first sound

Measured 2026-12-31 on the same computer, when the model was loaded already.

| | Before | Now |
| --- | --- | --- |
| Pocket TTS, 4 sentences | 6.5 s | 1.0 to 1.5 s |
| OmniVoice with a cloned voice, 20 sentences | 12.1 s | 2.0 s |
| VoxCPM2 | 0.2 to 0.9 s, from the trial | The same |

OmniVoice gives all of the sound at once, so how long the text is matters:

| Sentences | Made in | Lasts |
| --- | --- | --- |
| 1 | 2.0 s | 3 s |
| 4 | 2.0 s | 16 s |
| 8 | 6.2 s | 32 s |
| 20 | 12.3 s | 79 s |
| 40 | 25.6 s | 158 s |

- **The first sentence lasts 3 s,** so the next part must be made within that. About 4 sentences are, and 8 are not. With parts that grow from there, there was no pause in 79 s of sound.
- **sherpa-onnx divides a text into sentences itself,** and tells about each piece, so Pocket TTS needs no division for this.
- **The text of a recording must be right.** With a wrong one, OmniVoice made 72 s of sound of a sentence that lasts 3 s, and took 15 GB of the graphics card.

### Through the plugin

- **The same through the plugin,** later the same day, with a voice that was cloned from 4 to 5 seconds. English was heard without a wrong word from all three. VoxCPM2 began after 0.15 to 0.9 s, and needs 32 s for the first sentence, with loading. OmniVoice took 2 s for 5 s of sound, and Pocket TTS 1.9 s for 4 s. In one Danish sentence, Parakeet v3 heard one or two words with another spelling. Nobody has listened to this either.
- **A program that reads its input in a thread hangs on Windows** when SciPy is loaded, since that looks at the same input. OmniVoice did. The program therefore gives the libraries an empty one.
- **Python can refuse GitHub on Windows,** when the computer still has an old certificate that has expired. The downloads use the list of `certifi`.
- **Both models that speak fit on the graphics card together,** but not beside a model of 20 GB for agents.
- **VoxCPM2 needs `triton-windows`,** in the version that belongs to that of PyTorch. It is not installed by itself, and without it the model is slow and says so only in a warning.
- **VoxCPM2 kept 10.7 GB of the computer's memory,** and had reserved 22.4 GB, measured 2027-01-02. Its package first makes the model with weights of 32 bits, and then reads the real ones, of 16 bits. `mimalloc`, which PyTorch uses on Windows, kept what was freed. With `MIMALLOC_PURGE_DELAY=0` it is 2.2 GB and 10.3 GB, and the speed is the same. Much of what is still reserved is for the graphics card. While it is loaded, it still takes 11.5 GB for some seconds. OmniVoice uses 2.1 GB, and the setting changes nothing there.
- **OmniVoice does not start on Windows** unless `USE_HUB_KERNELS=NO` is set. `transformers` otherwise downloads code that needs Triton.
- **Recognise the original and not the cleaned sound.** After the cleaning, "portrait" was heard as "portal".

### Edda and Danish

Tried 2026-12-31 on the PC of the owner, with 44 recordings of Danes that read aloud, 511 s in all, from the test part of [FLEURS](https://huggingface.co/datasets/google/fleurs). The last recording was cut off, which counts against both.

| Model | Words wrong | Time for all | Runs on |
| --- | --- | --- | --- |
| Edda v0.2 | 84 of 984, 8.5 % | 29 s | Graphics card, at most 1.8 GB |
| Parakeet v3 | 184 of 984, 18.7 % | 44 s | Processor |

- **Edda runs with the packages of OmniVoice,** so it only downloads its model of 1.6 GB when that is installed.
- **It is only for Danish.** It wrote "I the hjertet af an antient forest" for an English sentence.
- **A long recording must be divided at pauses of 1.6 s or more.** After a long pause, Edda can leave out whole sentences. Of 43 of the recordings joined to one, 957 words, 126 were wrong when it was divided only at every 29 s, and 74 when it was also divided at such pauses. Heard one by one, 76 were wrong. Pauses of 0.7 and 1.0 s made no clear difference, with 83 and 84. More were wrong with timestamps, and when silence was removed.
- **It can still leave out a sentence** after a shorter pause: 8 other recordings joined to one had 35 wrong of 177, against 21 one by one. For Danish, short recordings are therefore the safest.
- **It hears words that nobody said in a short noise that stands alone,** such as "Tester en to tre fire". What is shorter than half a second therefore stays with the speech beside it.
- **Not explained:** the program with the model ended by itself once, while another program used the graphics card. It has not happened again in the runs after that.

## What to try next

Read on the web 2026-12-31. Nothing here has been tried on the computer of the owner.

**English is by far the most important language,** as the owner said the same day, and Danish is nice to have. Parakeet and VoxCPM2 are good at English already, so what is below is mostly about Danish.

**Recommended:** first Edda v0.2 for hearing Danish, and then Plapre 3 for speaking it. VoxCPM2 is still among the best that speak, so nothing has to replace it.

### Hearing

From the [open leaderboard for Danish](https://huggingface.co/datasets/RyeAI/danish-asr-leaderboard), with five public test sets. "Words wrong" is their average, and is higher than for clear speech into a microphone, since conversations and dialects are among them.

| Model | Words wrong | Parameters | Licence |
| --- | --- | --- | --- |
| [Edda v0.2 duo](https://huggingface.co/danish-foundation-models/edda-v0.2-duo) | 7.7 % | 2.4 billion | Apache 2.0 |
| [Edda v0.2 large](https://huggingface.co/danish-foundation-models/edda-v0.2-large) | 8.5 % | 1.5 billion | Apache 2.0 |
| [Edda v0.2](https://huggingface.co/danish-foundation-models/edda-v0.2) | 8.6 % | 0.8 billion | Apache 2.0 |
| [hviske v6](https://huggingface.co/syvai/hviske-v6) | 10.1 % | 1.2 billion | CC BY-NC 4.0, not for commercial use |
| Whisper large v3 | 23.6 % | 1.5 billion | Not looked up |
| **Parakeet v3, which F1 has** | 30.4 % | 0.6 billion | CC BY 4.0 |

Edda v0.2 is nearly as good as the larger two. Parakeet is far faster on the same computer, and stays for English. The leaderboard says nothing about English.

### Speaking

- **[Plapre 3](https://huggingface.co/syvai/plapre-3)** needs vLLM 0.15 and a package that is only on GitHub, and its makers do not say that it runs on Windows. They warn that newer versions repeat phrases. It has not been tried. It is made for Danish, by syv.ai. It has 335 million parameters, clones a voice, and is CC BY 4.0. Its makers say that a clone gets the broad character of a voice and not its finer identity, so VoxCPM2 can be nearer. [Another program](https://github.com/0xShug0/audio.cpp/pull/965) measured 2.6 GB on a graphics card and 0.04 s for a second of speech, on an RTX 5090.
- **[One test of 11 models that clone](https://terryl.in/en/blog/open-source-tts-voice-cloning)** put VoxCPM2 first in likeness, together with IndexTTS-2.5, and OmniVoice right after. It does not say whether Danish was among its 15 languages. It is one person's test, with each line made once.
- **[MOSS-TTS v1.5](https://github.com/OpenMOSS/MOSS-TTS)** knows Danish among 31 languages, streams, and is Apache 2.0, but has 4 or 8 billion parameters. Its small version, Nano, runs on the processor, and does not say on that page whether it knows Danish.
- **[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)** has ten languages without Danish. It is Apache 2.0, streams, and made few errors in the test above, so it is worth trying for English.
- **[Chatterbox](https://github.com/resemble-ai/chatterbox)** knows Danish, but its makers have not maintained it since August 2026.

### Unsloth

[Its interface](https://unsloth.ai/docs/basics/api.md) has `/v1/audio/speech`, `/v1/audio/transcriptions` and `/v1/images/generations`. Its [page about sound](https://unsloth.ai/docs/basics/audio) names Pocket TTS, Kokoro, VoxCPM2 and Qwen3-TTS, and Cohere Transcribe 2, Qwen3-ASR and Whisper for hearing. Neither says which of them the interface serves. A [model provider](../design/model-providers.md) could try many models this way, without F1 installing them.
