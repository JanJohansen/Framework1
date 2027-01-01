"""Runs the speech models of one environment, in the class Models of a file, for the plugin server, which starts it and talks to it through its standard input and output.

Each message is a line of JSON, followed by as many bytes as it says in "bytes". A request has a number, "request", and what to do, "do". It gets one or
more answers with the same number, of which the last one has "last" or "error". An error also has "trace", which says where it was. Sound is 16-bit whole numbers, little-endian, with one channel.

It ends when its input does, so that nothing is left behind when the plugin ends.

    python -I server.py <the file with the class Models, such as on_processor.py> <the folder with the models> <the models of the environment, as JSON>
"""

import importlib.util
import json
import os
import queue
import sys
import threading
import traceback

# Libraries write what they like to the standard output, which would disturb the answers. They get the error output instead,
# which the plugin writes to its log as usual lines, since libraries also write what is no error there. What has failed is in an answer.
# The programs belong to the plugin, whose folder is not written to.
sys.dont_write_bytecode = True
answers = os.fdopen(os.dup(1), "wb")
os.dup2(2, 1)
sys.stdout = sys.stderr
# They also look at the standard input when they are loaded, as SciPy does. Windows lets that wait for as long as somebody reads from it, which is always, so they get an empty one.
source = os.fdopen(os.dup(0), "rb")
nothing = os.open(os.devnull, os.O_RDONLY)
os.dup2(nothing, 0)
os.close(nothing)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

requests: "queue.Queue[tuple[dict, bytes] | None]" = queue.Queue()
cancelled: set[int] = set()


def answer(request: int, data: bytes = b"", **fields) -> None:
    line = json.dumps({"request": request, "bytes": len(data), **fields})
    answers.write(line.encode() + b"\n" + data)
    answers.flush()


def read_requests() -> None:
    """Runs in a thread of its own, so that a request can be cancelled while it is carried out."""
    while line := source.readline():
        message = json.loads(line)
        data = source.read(message.get("bytes", 0))
        if message["do"] == "cancel":
            cancelled.add(message["cancels"])
        else:
            requests.put((message, data))
    # Even in the middle of a request, since nobody waits for the answer.
    os._exit(0)


def carry_out(models, message: dict, data: bytes) -> None:
    request, what = message["request"], message["do"]
    if what == "load":
        models.load(message["model"])
    elif what == "unload":
        models.unload(message["model"])
    elif what == "speak":
        pieces = models.speak(message)
        for sound, rate in pieces:
            if request in cancelled:
                break
            answer(request, sound, sampleRate=rate)
        # What is still being made is stopped before the next request.
        pieces.close()
    elif what == "hear":
        return answer(request, text=models.hear(message, data), last=True)
    elif what == "clean":
        sound, rate = models.clean(message, data)
        return answer(request, sound, sampleRate=rate, last=True)
    elif what == "encode":
        from sound import encode

        return answer(request, encode(data, message["sampleRate"], message["format"]), last=True)
    elif what == "decode":
        from sound import decode

        sound, rate = decode(data)
        return answer(request, sound, sampleRate=rate, last=True)
    else:
        raise ValueError(f'Nobody knows how to "{what}"')
    answer(request, last=True)


def main() -> None:
    file, folder, known = sys.argv[1:4]
    description = importlib.util.spec_from_file_location("models", file)
    module = importlib.util.module_from_spec(description)
    description.loader.exec_module(module)
    models = module.Models(folder, json.loads(known))
    threading.Thread(target=read_requests, daemon=True).start()
    answer(0, ready=True)
    while True:
        message, data = requests.get()
        request = message["request"]
        try:
            if request in cancelled:
                answer(request, last=True)
            else:
                carry_out(models, message, data)
        except Exception as error:
            answer(request, error=str(error) or type(error).__name__, trace=traceback.format_exc())
        cancelled.discard(request)


main()
