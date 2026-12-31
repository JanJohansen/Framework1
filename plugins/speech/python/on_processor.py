"""Parakeet, Pocket TTS and DPDFNet, which run on the processor with sherpa-onnx."""

import os
import queue
import threading

import numpy as np
import sherpa_onnx
import soundfile

from files import folder_of
from sound import from_bytes, to_bytes

threads = max(1, min(4, (os.cpu_count() or 2) // 2))
# A recording that is longer is heard in parts, since the memory that Parakeet needs grows with the length.
longest_part = 60


def load_parakeet(file):
    return sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=file("encoder"), decoder=file("decoder"), joiner=file("joiner"), tokens=file("tokens"), num_threads=threads, model_type="nemo_transducer"
    )


def load_pocket(file):
    pocket = sherpa_onnx.OfflineTtsPocketModelConfig(
        lm_flow=file("lm_flow"), lm_main=file("lm_main"), encoder=file("encoder"), decoder=file("decoder"),
        text_conditioner=file("text_conditioner"), vocab_json=file("vocab"), token_scores_json=file("token_scores"),
    )
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(pocket=pocket, num_threads=threads)))


def load_dpdfnet(file):
    config = sherpa_onnx.OfflineSpeechDenoiserConfig()
    config.model.dpdfnet.model = file("dpdfnet")
    config.model.num_threads = threads
    return sherpa_onnx.OfflineSpeechDenoiser(config)


# By the engine that `environments.ts` gives a model. Each gets what finds a file.
engines = {"parakeet": load_parakeet, "pocket": load_pocket, "dpdfnet": load_dpdfnet}


class Models:
    def __init__(self, folder: str, known: dict):
        self.folder, self.known = folder, known
        self.loaded = {}

    def folder_of(self, model: str) -> str:
        return folder_of(self.folder, model, self.known[model])

    def load(self, model: str) -> None:
        if model in self.loaded:
            return
        folder = self.folder_of(model)

        def file(start: str) -> str:
            """The only file whose name begins so. What follows says how many bits the parameters have, such as `decoder.int8.onnx`."""
            [name] = [each for each in os.listdir(folder) if each.startswith(start) and each.endswith((".onnx", ".txt", ".json"))]
            return os.path.join(folder, name)

        self.loaded[model] = engines[self.known[model]["engine"]](file)

    def unload(self, model: str) -> None:
        self.loaded.pop(model, None)

    def speak(self, message: dict):
        model = message["model"]
        self.load(model)
        # It cannot speak without a voice, so it has one of its own.
        recording = message.get("recording") or os.path.join(self.folder_of(model), "test_wavs", "bria.wav")
        samples, rate = soundfile.read(recording, dtype="float32", always_2d=True)
        config = sherpa_onnx.GenerationConfig()
        config.reference_audio = samples[:, 0]
        config.reference_sample_rate = rate
        config.reference_text = message.get("recordingText") or ""
        yield from in_pieces(self.loaded[model], message["text"], config)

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
        model = message["model"]
        self.load(model)
        cleaned = self.loaded[model](from_bytes(data), message["sampleRate"])
        return to_bytes(cleaned.samples), cleaned.sample_rate


def in_pieces(speaker, text: str, config):
    """Gives the sound while it is made. The library tells about each piece by calling a function, so it runs in a thread of its own. It stops when nobody wants more."""
    pieces = queue.Queue()
    is_wanted = True

    def made(samples, _progress) -> int:
        pieces.put(to_bytes(samples))
        return 1 if is_wanted else 0

    def generate() -> None:
        try:
            speaker.generate(text, config, made)
            pieces.put(None)
        except Exception as error:
            pieces.put(error)

    thread = threading.Thread(target=generate)
    thread.start()
    try:
        while (piece := pieces.get()) is not None:
            if isinstance(piece, Exception):
                raise piece
            yield piece, speaker.sample_rate
    finally:
        is_wanted = False
        thread.join()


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
