"""Sound between the 16-bit whole numbers that are sent and the fractions from -1 to 1 that the models use, and files with sound."""

import io

import numpy as np


def to_bytes(samples) -> bytes:
    return (np.clip(np.asarray(samples, dtype=np.float32).squeeze(), -1, 1) * 32767).astype("<i2").tobytes()


def from_bytes(data: bytes) -> np.ndarray:
    return np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768


def encode(data: bytes, rate: int, format: str) -> bytes:
    import soundfile

    file = io.BytesIO()
    soundfile.write(file, np.frombuffer(data, dtype="<i2"), rate, format=format.upper())
    return file.getvalue()


def decode(file: bytes):
    import soundfile

    try:
        samples, rate = soundfile.read(io.BytesIO(file), dtype="float32", always_2d=True)
    except soundfile.LibsndfileError as error:
        raise ValueError(error.error_string) from None
    return to_bytes(samples.mean(axis=1)), rate
