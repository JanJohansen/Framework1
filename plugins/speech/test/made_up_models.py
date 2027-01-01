"""Made-up models for the test of `python/server.py`, which needs nothing but Python."""

import os
import sys


class Models:
    def __init__(self, folder, known):
        self.folder = folder
        self.known = known
        # As a library does that does not know that somebody reads the output.
        print("Loading a library")

    def load(self, model):
        # As SciPy does when it is loaded. Windows lets this wait for ever when somebody is reading from the same input.
        try:
            os.lseek(0, 0, os.SEEK_CUR)
        except OSError:
            pass
        print("Loading", model, self.known[model]["engine"])
        # As many libraries do with what is no error.
        print("Loading weights: 100%", file=sys.stderr)

    def unload(self, model):
        raise RuntimeError(f"{model} does not let go")

    def speak(self, message):
        while True:
            yield b"\x01\x00" * 4, 24000

    def hear(self, message, data):
        return f"{len(data)} bytes in {self.folder}"

    def clean(self, message, data):
        return data[::-1], message["sampleRate"]
