# Speech models

Which languages the speech models of the owner know, and what they need, for the [orchestrator](../design/orchestrator.md#proposal-speech). Read on the web 2026-12-29. Nothing has been tried in F1.

| | Parakeet-TDT 0.6B | OmniVoice | Pocket TTS |
| --- | --- | --- | --- |
| Does | Speech to text | Text to speech | Text to speech |
| Languages | v2 only English. v3 has 25 European ones, with Danish | More than 600. Danish is in [its list](https://github.com/k2-fsa/OmniVoice/blob/HEAD/docs/languages.md) | [English, French, German, Portuguese, Italian, Spanish and Dutch](https://github.com/kyutai-labs/pocket-tts) |
| Runs on | Processor or graphics card. There are int8 versions of v2 and v3 for sherpa-onnx | Graphics card, with Python and PyTorch | Processor. With Python, or as a program without it, also for Windows and Linux |
| Licence | Not looked into | The code is Apache 2.0. The model itself is said to be **CC-BY-NC, so not for commercial use**. To be checked in its [model card](https://huggingface.co/k2-fsa/OmniVoice) | Not looked into. The voices have licences of their own |

Other sources: [Parakeet v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2), [the paper about v3](https://arxiv.org/html/2509.14128v2) and [a comparison of the two](https://spokenly.app/blog/parakeet-models).

**Not known yet:** how good Parakeet v3 and OmniVoice are in Danish, and how much memory OmniVoice takes on the graphics card beside a local model. Both must be tried.
