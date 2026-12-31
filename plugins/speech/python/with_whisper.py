"""Models with the design of Whisper, such as Edda, which hear."""

from files import folder_of
from on_graphics_card import give_back, require_room
from sound import from_bytes, utterances_of

# In seconds. Whisper hears no more than 30 at a time.
longest_part = 29
# In seconds. After a long pause, Whisper can leave out the rest, so each side of it is heard by itself. Shorter ones made no clear difference when they were tried.
longest_pause = 1.6


class Models:
    def __init__(self, folder: str, known: dict):
        self.folder, self.known = folder, known
        self.loaded = {}

    def load(self, model: str) -> None:
        if model in self.loaded:
            return
        require_room(model.capitalize(), 2)
        import torch
        from transformers import pipeline

        self.loaded[model] = pipeline("automatic-speech-recognition", model=folder_of(self.folder, model, self.known[model]), device="cuda", dtype=torch.float16)

    def unload(self, model: str) -> None:
        self.loaded.pop(model, None)
        give_back()

    def hear(self, message: dict, data: bytes) -> str:
        model, rate = message["model"], message["sampleRate"]
        self.load(model)
        samples = from_bytes(data)
        texts = (self.loaded[model]({"raw": samples[start:end], "sampling_rate": rate})["text"].strip() for start, end in utterances_of(samples, rate, longest_pause, longest_part))
        return " ".join(text for text in texts if text)
