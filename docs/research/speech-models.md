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

- **The same through the plugin,** later the same day, with a voice that was cloned from 4 to 5 seconds. English was heard without a wrong word from all three. VoxCPM2 began after 0.15 to 0.9 s, and needs 32 s for the first sentence, with loading. OmniVoice took 2 s for 5 s of sound, and Pocket TTS 1.9 s for 4 s. In one Danish sentence, Parakeet v3 heard one or two words with another spelling. Nobody has listened to this either.
- **A program that reads its input in a thread hangs on Windows** when SciPy is loaded, since that looks at the same input. OmniVoice did. The program therefore gives the libraries an empty one.
- **Python can refuse GitHub on Windows,** when the computer still has an old certificate that has expired. The downloads use the list of `certifi`.
- **Both models that speak fit on the graphics card together,** but not beside a model of 20 GB for agents.
- **VoxCPM2 needs `triton-windows`,** in the version that belongs to that of PyTorch. It is not installed by itself, and without it the model is slow and says so only in a warning.
- **OmniVoice does not start on Windows** unless `USE_HUB_KERNELS=NO` is set. `transformers` otherwise downloads code that needs Triton.
- **Recognise the original and not the cleaned sound.** After the cleaning, "portrait" was heard as "portal".
