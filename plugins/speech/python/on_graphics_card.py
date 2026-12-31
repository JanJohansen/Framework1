"""What the models on the graphics card have in common."""

import gc

import torch


def require_room(name: str, needed: float) -> None:
    """Fails in words when the model does not fit. `needed` is in GB."""
    if not torch.cuda.is_available():
        raise RuntimeError(f"{name} needs a graphics card from NVIDIA, and none was found")
    free, _ = torch.cuda.mem_get_info()
    if free < needed * 1e9:
        raise RuntimeError(f"{name} needs about {needed:g} GB on the graphics card, and only {free / 1e9:.1f} GB are free. Another program, such as one with a model for agents, uses the rest")


def give_back() -> None:
    """Gives the memory of what is not used any more back to other programs."""
    gc.collect()
    torch.cuda.empty_cache()
