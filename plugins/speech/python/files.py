"""Where the files of the models are, and how they get there. Everything is of a fixed version: a file with its checksum, or a repo at Hugging Face with its commit."""

import hashlib
import os
import shutil
import ssl
import sys
import tarfile
import urllib.request

releases = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
archives = {
    "parakeet-v3": (f"{releases}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2", "45894326b0394a80b928be7f80dad937e94275acd0ebbd8de356c95f4d539f9d"),
    "parakeet-v2": (f"{releases}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2", "32138e576b4f074155bb3c51f3a7c242c741948b5fce2c6e670cfbf43ccd4775"),
    "pocket-tts": (f"{releases}/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2", "f4da7c7bd465f7b91e89191487fe90504396a51d6f0bcf94d0787633e2657293"),
    "dpdfnet": (f"{releases}/speech-enhancement-models/dpdfnet2_48khz_hr.onnx", "0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928"),
}
repos = {
    "voxcpm": ("openbmb/VoxCPM2", "7936080b41163874f38610f46f438e2c0757f9fd"),
    "omnivoice": ("k2-fsa/OmniVoice", "3fc979d1cd72492cd679c5ac2611e0d7ac047ba1"),
}


def folder_of(models: str, model: str) -> str:
    """The files of a model that is installed."""
    if model in archives:
        return os.path.join(models, model)
    from huggingface_hub import snapshot_download

    repo, commit = repos[model]
    return snapshot_download(repo, revision=commit, local_files_only=True)


def install(models: str, model: str) -> None:
    if model in repos:
        from huggingface_hub import snapshot_download

        repo, commit = repos[model]
        snapshot_download(repo, revision=commit)
        return
    url, checksum = archives[model]
    place = os.path.join(models, model)
    partial = place + ".partial"
    # What is left of an attempt that was interrupted.
    shutil.rmtree(partial, ignore_errors=True)
    os.makedirs(partial)
    file = os.path.join(partial, url.rsplit("/", 1)[1])
    download(url, file, checksum)
    if file.endswith(".tar.bz2"):
        print("Unpacking", flush=True)
        with tarfile.open(file) as archive:
            archive.extractall(partial, filter="data")
        os.remove(file)
        [only] = os.listdir(partial)
        inside = os.path.join(partial, only)
        for name in os.listdir(inside):
            os.rename(os.path.join(inside, name), os.path.join(partial, name))
        os.rmdir(inside)
    shutil.rmtree(place, ignore_errors=True)
    os.rename(partial, place)


def download(url: str, file: str, checksum: str) -> None:
    import certifi

    # The certificates of Windows can hold an old one that has expired, with which Python refuses GitHub. This list has only those that are valid.
    trusted = ssl.create_default_context(cafile=certifi.where())
    seen = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=60, context=trusted) as source, open(file, "wb") as target:
        total, got, told = int(source.headers.get("Content-Length") or 0), 0, -1
        while piece := source.read(1 << 20):
            target.write(piece)
            seen.update(piece)
            got += len(piece)
            if total and (now := got * 100 // total) >= told + 5:
                told = now
                print(f"Downloading, {now} %", flush=True)
    if seen.hexdigest() != checksum:
        raise ValueError("The file that was downloaded is not the expected one, so it is not used")


if __name__ == "__main__":
    install(sys.argv[1], sys.argv[2])
