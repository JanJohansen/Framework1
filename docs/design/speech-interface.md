# The interface of OpenAI for speech

**Agreed 2026-12-31.** The owner asked whether speech has a standard like that of OpenAI for language models, and wants F1 to serve and use it.

It has. OpenAI [describes it](https://github.com/openai/openai-openapi) together with that for language models, and it is addressed in the same way: an address that ends with `/v1`, and a key as `Authorization: Bearer`.

| Request | Does |
| --- | --- |
| `POST /v1/audio/speech` | Text to speech: `model`, `input`, `voice`, and if wanted `instructions`, `response_format` and `speed` |
| `POST /v1/audio/transcriptions` | Speech to text: a `file`, `model`, and if wanted `language` and `response_format` |
| `GET /v1/models` | Which models there are |

## What F1 serves

- **The port is the one that there is,** 4310, with the same key. Other programs then use `http://192.168.1.20:4310/v1`.
- **The models have the names that F1 gives them,** such as `voxcpm` and `parakeet-v3`. Whoever asks for another, such as `tts-1`, is told which there are.
- **`voice` is the ID of a voice,** such as `anna`. With `default`, or without one, the model uses its own. **`instructions` is the style**, which only VoxCPM2 follows.
- **`mp3`, `wav`, `flac` and `pcm` are served,** and what else is asked for is refused with a text that says so. `mp3` is what a program gets that asks for nothing.
- **`wav` and `pcm` are sent while the sound is made,** and `mp3` and `flac` when all of it is there. `pcm` has 24,000 samples a second, as that of OpenAI.
- **A file to be heard can be WAV, MP3, FLAC or Ogg,** and the answer is `json` or `text`. The language is recognised by the model, so `language` changes nothing there.
- **`speed` other than 1 is refused,** since the models have no such setting.
- **The language of a text is an addition,** `language`, since OpenAI has none for speaking, and OmniVoice becomes better with it. It can be left out.

## What F1 uses

- **Another F1 is asked in the same way** as any other program, for speaking and hearing.
- **A server that is not F1** can be given with its address and key. Its models are then shown among those of F1, and its voices are its own. This is not built, and waits for [model providers](model-providers.md).

## What the standard does not have

F1 keeps requests of its own for this, beside the others, and works without them when the server is another program:

- The voices with their recordings, which are copied so that they can be used when the other computer is off.
- That something has changed, such as a new voice, without asking again and again.
