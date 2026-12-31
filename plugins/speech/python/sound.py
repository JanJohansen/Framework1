"""Sound between the 16-bit whole numbers that are sent and the fractions from -1 to 1 that the models use."""

import numpy as np


def to_bytes(samples) -> bytes:
    return (np.clip(np.asarray(samples, dtype=np.float32).squeeze(), -1, 1) * 32767).astype("<i2").tobytes()


def from_bytes(data: bytes) -> np.ndarray:
    return np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768
