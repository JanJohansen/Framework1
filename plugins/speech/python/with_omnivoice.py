"""OmniVoice, which knows most languages. The sound comes when all of it is made."""

from files import folder_of
from on_graphics_card import give_back, require_room
from sound import to_bytes

sample_rate = 24000


class Models:
    def __init__(self, folder: str, known: dict):
        self.folder, self.known = folder, known
        self.model = None
        # Of the voice that was used last.
        self.prompt = (None, None)

    def load(self, _: str) -> None:
        if self.model:
            return
        require_room("OmniVoice", 4.5)
        import torch
        from omnivoice import OmniVoice

        self.model = OmniVoice.from_pretrained(folder_of(self.folder, "omnivoice", self.known["omnivoice"]), device_map="cuda:0", dtype=torch.float16)

    def unload(self, _: str) -> None:
        self.model, self.prompt = None, (None, None)
        give_back()

    def speak(self, message: dict):
        self.load("omnivoice")
        voice = {}
        if recording := message.get("recording"):
            key = (recording, message.get("recordingText"))
            if self.prompt[0] != key:
                self.prompt = (key, self.model.create_voice_clone_prompt(ref_audio=recording, ref_text=key[1]))
            voice["voice_clone_prompt"] = self.prompt[1]
        [made] = self.model.generate(text=message["text"], language=message.get("language"), **voice)
        yield to_bytes(made), sample_rate
