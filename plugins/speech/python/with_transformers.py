"""The models that share the packages of OmniVoice. Each is loaded and unloaded by itself."""

import importlib

# The file with the class Models, by the engine that `environments.ts` gives a model. One is read only when it is used.
files = {"omnivoice": "with_omnivoice", "whisper": "with_whisper"}


class Models:
    def __init__(self, folder: str, known: dict):
        self.folder, self.known = folder, known
        self.engines = {}

    def engine_of(self, model: str):
        engine = self.known[model]["engine"]
        if engine not in self.engines:
            self.engines[engine] = importlib.import_module(files[engine]).Models(self.folder, self.known)
        return self.engines[engine]

    def load(self, model: str) -> None:
        self.engine_of(model).load(model)

    def unload(self, model: str) -> None:
        self.engine_of(model).unload(model)

    def speak(self, message: dict):
        return self.engine_of(message["model"]).speak(message)

    def hear(self, message: dict, data: bytes) -> str:
        return self.engine_of(message["model"]).hear(message, data)
