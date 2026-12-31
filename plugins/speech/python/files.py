"""Where the files of the models are, and how they get there. Everything is of a fixed version: a file with its checksum, or a repo at Hugging Face with its commit.

    python -u files.py <the folder with the models> <the model> <all models of the environment, as JSON>
"""

import hashlib
import json
import os
import shutil
import ssl
import sys
import tarfile
import urllib.request


def folder_of(models: str, model: str, source: dict) -> str:
    """The files of a model that is installed. `source` is where they came from, as `environments.ts` says it."""
    if "repo" not in source:
        return os.path.join(models, model)
    from huggingface_hub import snapshot_download

    return snapshot_download(source["repo"], revision=source["commit"], local_files_only=True)


def install(models: str, model: str, source: dict) -> None:
    if "repo" in source:
        from huggingface_hub import snapshot_download

        snapshot_download(source["repo"], revision=source["commit"])
        return
    url, checksum = source["url"], source["checksum"]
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
    install(sys.argv[1], sys.argv[2], json.loads(sys.argv[3])[sys.argv[2]])
