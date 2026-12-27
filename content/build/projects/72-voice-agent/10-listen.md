---
title: Is somebody speaking?
stage: The parts that do the work
file: listening.py
gives: The moments when a person speaks, without the noise
prod: Production voice pipelines use a lightweight [[vad|voice activity detection]] model like Silero to detect speech, paired with smart [[endpointing]] to decide when a caller's turn is truly done, even looking at the transcript so a pause mid-phone-number ("my number is 0-8-0...") does not cut them off.
deep: multimodal
---
A live phone call does not arrive as tidy sentences: it streams in as tiny 100-millisecond slices of audio loudness. Somewhere inside that stream are real words, natural thinking pauses ("I'd like to book... uh... Thursday"), background hum, and brief sharp clicks like a door shutting or a cough.

Turning that raw stream into clean speech spans is a balancing act. If your `patience` is too short, every mid-sentence breath splits one thought in two and causes the agent to talk over the caller; if you wait too long, every reply drags with awkward dead air. Merging loud slices separated by brief pauses (and discarding tiny bursts shorter than `shortest`) gives the agent clean turns without chasing clicks.

```build
=== task
Return the speech parts as `(start, end)`: from the first loud piece to just after the last. Pauses shorter than `patience` pieces belong to the part. Drop parts shorter than `shortest`, such as a click.
=== starter
def speech_parts(loudness: list[float], threshold: float = 0.2, patience: int = 6, shortest: int = 2) -> list[tuple[int, int]]:
    loud = [i for i, x in enumerate(loudness) if x > threshold]
    return [(i, i + 1) for i in loud]
=== lines
x > threshold :: A fixed value fails in a noisy street. Real systems compare with the background noise of the last seconds.
return [(i, i + 1) for i in loud] :: Every loud moment is its own part. Join a new one to the last part if the gap between them is smaller than `patience`.
=== check
One sentence with a pause :: speech_parts(CALL, 0.2, 6) == [(4, 12)]
Impatient cuts it in two :: speech_parts(CALL, 0.2, 2) == [(4, 7), (9, 12)]
Ignores a click :: speech_parts(CLICK) == []
Silence is fine :: speech_parts([0.0] * 5) == [] and speech_parts([]) == []
=== helpers
from sounds import CALL, CLICK
=== hint
`if parts and i - parts[-1][1] < patience: parts[-1] = (parts[-1][0], i + 1)`, else append `(i, i + 1)`. Filter by length at the end.
=== solution
def speech_parts(loudness: list[float], threshold: float = 0.2, patience: int = 6, shortest: int = 2) -> list[tuple[int, int]]:
    parts = []
    for i, x in enumerate(loudness):
        if x <= threshold:
            continue
        if parts and i - parts[-1][1] < patience:
            parts[-1] = (parts[-1][0], i + 1)
        else:
            parts.append((i, i + 1))
    return [(a, b) for a, b in parts if b - a >= shortest]
```
