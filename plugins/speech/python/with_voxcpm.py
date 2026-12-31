"""VoxCPM2, which speaks in the way that it is told to, and gives the sound in pieces while it is made."""

from files import folder_of
from on_graphics_card import give_back, require_room
from sound import to_bytes


class Models:
    def __init__(self, folder: str, known: dict):
        self.folder, self.known = folder, known
        self.model = None

    def load(self, _: str) -> None:
        if self.model:
            return
        require_room("VoxCPM2", 7.5)
        from voxcpm import VoxCPM

        self.model = VoxCPM.from_pretrained(folder_of(self.folder, "voxcpm", self.known["voxcpm"]), load_denoiser=False)

    def unload(self, _: str) -> None:
        self.model = None
        give_back()

    def speak(self, message: dict):
        self.load("voxcpm")
        text, style, recording, recording_text = (message.get(name) for name in ("text", "style", "recording", "recordingText"))
        voice = {"reference_wav_path": recording} if recording else {}
        if style:
            text = f"({style}){text}"
        elif recording and recording_text:
            # The nearest to the recording, also in how it is said, so it leaves no room for a style.
            voice |= {"prompt_wav_path": recording, "prompt_text": recording_text}
        for piece in self.model.generate_streaming(text=text, **voice):
            yield to_bytes(piece), self.model.tts_model.sample_rate
