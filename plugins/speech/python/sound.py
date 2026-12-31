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


def parts_of(samples: np.ndarray, rate: int, longest_part: int):
    """Divides what is longer than so many seconds where it is most quiet, so that no word is cut in two."""
    start, longest, window = 0, longest_part * rate, rate // 5
    while len(samples) - start > longest:
        near = samples[start + longest // 2 : start + longest]
        loudness = np.add.reduceat(near**2, np.arange(0, len(near) - window, window))
        end = start + longest // 2 + int(np.argmin(loudness)) * window + window // 2
        yield start, end
        start = end
    yield start, len(samples)


def utterances_of(samples: np.ndarray, rate: int, pause: float, longest_part: int):
    """Divides in the middle of pauses of at least so many seconds, and what is still too long as `parts_of` does. Nothing is left out, since what seems to be silence can be a weak voice."""
    window = rate // 20
    loudness = np.sqrt(np.add.reduceat(samples**2, np.arange(0, len(samples), window)) / window) if len(samples) else np.zeros(1)
    # Compared with the speech itself, so that a weak recording is divided too. In much noise there is no pause.
    [heard] = np.nonzero(loudness > 0.1 * np.percentile(loudness, 95))
    ends = [index for index in range(1, len(heard)) if (heard[index] - heard[index - 1] - 1) * window >= pause * rate]
    start, first = 0, 0
    for end in ends:
        # What is shorter than half a second can be a breath or a click, in which a model hears words that nobody said. It stays with what is beside it.
        if min(end - first, len(heard) - end) < 10:
            continue
        middle = int(heard[end - 1] + heard[end] + 1) // 2 * window
        for part_start, part_end in parts_of(samples[start:middle], rate, longest_part):
            yield start + part_start, start + part_end
        start, first = middle, end
    for part_start, part_end in parts_of(samples[start:], rate, longest_part):
        yield start + part_start, start + part_end
