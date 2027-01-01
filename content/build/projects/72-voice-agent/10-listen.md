---
title: Voice activity: is somebody speaking?
stage: The parts that do the work
file: listening.py
gives: The moments when a person speaks, without the noise
prod: Voice apps use a small [[vad|voice activity detection]] model such as Silero to hear when someone is speaking. Deciding when they've finished is called [[endpointing]], and it's harder. If someone says "my number is 0-8-0..." and pauses, you don't want to cut in.
deep: multimodal
---
A phone call arrives as a stream of tiny pieces. For each tenth of a second, you know how loud it was, from 0 to 1. Here is a caller who says a sentence, with a short pause in the middle:

```python
from sounds import CALL

for i, x in enumerate(CALL[:15]):
    print(f"{i:2} {'#' * int(x * 40)}")
```

```output
 0 #
 1 ##
 2 ##
 3 ##
 4 ################
 5 ########################
 6 ####################
 7 ####
 8 ##
 9 ######################
10 ########################
11 ################
12 ##
13 #
14 ##
```

You see two loud stretches, from 4 to 6 and from 9 to 11. In between, somebody is thinking. It is never completely quiet, because there is always some noise in the room.

Finding the speech in the sound is called [[vad|voice activity detection]].

## How long is a pause?

Is this one sentence or two? It depends on your patience. If you count each short pause as the end, the agent cuts people off while they are thinking. If you wait very long, there is an awkward silence after every sentence. Deciding when somebody has finished is called [[endpointing]], and it is the hardest question of all in voice agents.

## Join the pieces

Go through the loud pieces. If one is close enough to the last part, make this part longer. Otherwise a new one begins. In a list, you can replace the last element with `parts[-1] = ...`:

```python
parts = []
for i in [4, 5, 6, 9, 10]:
    if parts and i - parts[-1][1] < 2:
        parts[-1] = (parts[-1][0], i + 1)
    else:
        parts.append((i, i + 1))
    print(i, "->", parts)
```

```output
4 -> [(4, 5)]
5 -> [(4, 6)]
6 -> [(4, 7)]
9 -> [(4, 7), (9, 10)]
10 -> [(4, 7), (9, 11)]
```

As with ranges in Python, the end is the first number that no longer belongs to it. Here the patience is 2, so there are two parts. With a patience of 6, they become one.

## Not everything loud is speech

A door that slams is very loud, but it lasts only a tenth of a second. So throw away parts that are too short, but only **at the end**. While you are still going through, a short part can still grow.

```predict
Q: Somebody reads out a phone number: "Zero eight zero ... four four one ...". Which patience do they need?
- A short one, since numbers are short words >> Between the groups, they look at the paper.
+ A longer one, because they pause in the middle >> The right patience depends on what is being said. Good agents wait longer when they have just asked for a number.
- The same as always >> Then the agent cuts them off after the first group.
```

```build
=== task
`speech_parts` makes a part of its own out of every loud piece.

1. Join a loud piece to the last part, if the distance to its end is smaller than `patience`.
2. At the end, leave out the parts that are shorter than `shortest`.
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

## What you have now

A listener that recognises one sentence as one sentence, even if somebody breathes in the middle, and that ignores slamming doors. In production, a small model such as Silero judges whether a sound is a voice. The question of patience remains yours.

The caller has finished. From now on, the clock is running.
