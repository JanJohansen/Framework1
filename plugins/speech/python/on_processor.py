"""Parakeet, Pocket TTS and DPDFNet, which run on the processor with sherpa-onnx."""

import os

import numpy as np
import sherpa_onnx
import soundfile

from files import folder_of
from sound import from_bytes, to_bytes

threads = max(1, min(4, (os.cpu_count() or 2) // 2))
# A recording that is longer is heard in parts, since the memory that Parakeet needs grows with the length.
longest_part = 60


class Models:
    def __init__(self, folder: str):
        self.folder = folder
        self.loaded = {}

    def load(self, model: str) -> None:
        if model in self.loaded:
            return
        folder = folder_of(self.folder, model)
        file = lambda name: os.path.join(folder, name)
        if model.startswith("parakeet"):
            self.loaded[model] = sherpa_onnx.OfflineRecognizer.from_transducer(
                encoder=file("encoder.int8.onnx"), decoder=file("decoder.int8.onnx"), joiner=file("joiner.int8.onnx"), tokens=file("tokens.txt"), num_threads=threads, model_type="nemo_transducer"
            )
        elif model == "pocket-tts":
            pocket = sherpa_onnx.OfflineTtsPocketModelConfig(
                lm_flow=file("lm_flow.int8.onnx"), lm_main=file("lm_main.int8.onnx"), encoder=file("encoder.onnx"), decoder=file("decoder.int8.onnx"),
                text_conditioner=file("text_conditioner.onnx"), vocab_json=file("vocab.json"), token_scores_json=file("token_scores.json"),
            )
            self.loaded[model] = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(pocket=pocket, num_threads=threads)))
        else:
            config = sherpa_onnx.OfflineSpeechDenoiserConfig()
            [name] = [each for each in os.listdir(folder) if each.endswith(".onnx")]
            config.model.dpdfnet.model = file(name)
            config.model.num_threads = threads
            self.loaded[model] = sherpa_onnx.OfflineSpeechDenoiser(config)

    def unload(self, model: str) -> None:
        self.loaded.pop(model, None)

    def speak(self, message: dict):
        self.load("pocket-tts")
        # It cannot speak without a voice, so it has one of its own.
        recording = message.get("recording") or os.path.join(folder_of(self.folder, "pocket-tts"), "test_wavs", "bria.wav")
        samples, rate = soundfile.read(recording, dtype="float32", always_2d=True)
        config = sherpa_onnx.GenerationConfig()
        config.reference_audio = samples[:, 0]
        config.reference_sample_rate = rate
        config.reference_text = message.get("recordingText") or ""
        made = self.loaded["pocket-tts"].generate(message["text"], config)
        yield to_bytes(made.samples), made.sample_rate

    def hear(self, message: dict, data: bytes) -> str:
        model, rate = message["model"], message["sampleRate"]
        self.load(model)
        samples = from_bytes(data)
        texts = []
        for start, end in parts_of(samples, rate):
            stream = self.loaded[model].create_stream()
            stream.accept_waveform(rate, samples[start:end])
            self.loaded[model].decode_stream(stream)
            texts.append(stream.result.text.strip())
        return " ".join(text for text in texts if text)

    def clean(self, message: dict, data: bytes):
        self.load("dpdfnet")
        cleaned = self.loaded["dpdfnet"](from_bytes(data), message["sampleRate"])
        return to_bytes(cleaned.samples), cleaned.sample_rate


def parts_of(samples: np.ndarray, rate: int):
    """Divides what is long where it is most quiet, so that no word is cut in two."""
    start, longest, window = 0, longest_part * rate, rate // 5
    while len(samples) - start > longest:
        near = samples[start + longest // 2 : start + longest]
        loudness = np.add.reduceat(near**2, np.arange(0, len(near) - window, window))
        end = start + longest // 2 + int(np.argmin(loudness)) * window + window // 2
        yield start, end
        start = end
    yield start, len(samples)
