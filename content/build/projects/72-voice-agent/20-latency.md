---
title: A latency budget: where does the second go?
stage: The parts that do the work
file: latency.py
gives: An answer in under a second, and a list of what to cut
prod: Write your [[latency-budget]] down where the whole team can see it. When someone suggests "just a quick safety check, 300 ms", you can all see where that time would have to come from.
deep: cost-and-latency#Where the seconds go | inference#Two phases
---
Between "the caller has finished" and "the agent speaks", four stages have to be passed through:

1. **Silence**: wait until it is certain that they have finished.
2. **Speech to text**: write down what was said.
3. **The model**: think of an answer.
4. **Text to speech**: turn it into sound.

If each stage waits until the one before is completely finished, it takes several seconds. But each of them can pass on its **first piece** at once, while it is still working on the rest. This is [[streaming]] through a chain. Then only the first pieces add up:

```python
stages = {"silence": (600, 0), "speech to text": (200, 300), "model": (400, 2500), "text to speech": (150, 1200)}

print("first pieces only:", sum(first for first, rest in stages.values()), "ms")
print("everything:       ", sum(first + rest for first, rest in stages.values()), "ms")
```

```output
first pieces only: 1350 ms
everything:        5350 ms
```

Each stage has two numbers here: the time until its first piece, and the time for the rest. The same work, but the caller hears something much earlier.

## Which one do you make faster?

Your first thought is probably: the slowest. But look at this:

```python
now = {"silence": 600, "model": 700}
target = {"silence": 300, "model": 600}
for stage in now:
    print(stage, "is", now[stage] - target[stage], "ms above its target")
```

```output
silence is 300 ms above its target
model is 100 ms above its target
```

The model takes longer, but there is little to gain. The silence is 300 ms above what is possible. So each stage gets a target, and you look for the one furthest above it. Such a list of targets is a [[latency-budget]]. It works like one for money: whoever wants to spend more must say where it comes from.

```predict
Q: A colleague suggests a safety check before each answer. "It only takes 300 ms." What do you say?
- No, speed is everything >> Perhaps the check is important. Then it is worth its time.
+ "Where do we take the 300 ms from?" >> That is the use of a budget. Perhaps it can run at the same time as something else.
- Yes, nobody notices 300 ms >> Three such suggestions, and it is almost a second.
```

```build
=== task
All three functions calculate the wrong thing:

1. `first_sound`: the stages run one after the other, so add up their times.
2. `whole_answer`: without streaming, `first` **and** `rest` of each stage count.
3. `biggest_saving`: the stage that is furthest **above its target**. A stage without a target counts as on target. If none is above, return `None`.
=== starter
def first_sound(stages: dict[str, float]) -> float:
    return max(stages.values())

def whole_answer(stages: dict[str, tuple[float, float]]) -> float:
    return sum(first for first, rest in stages.values())

def biggest_saving(stages: dict[str, float], targets: dict[str, float]) -> str | None:
    return max(stages, key=stages.get)
=== lines
return max(stages.values()) :: They run one after another, not side by side. The first word cannot be spoken before it is thought.
max(stages, key=stages.get) :: The longest stage is not always the one to fix. 500 ms for a model may be the best there is, while 600 ms of silence could easily be 300.
=== check
First pieces add up :: first_sound({"a": 300, "b": 200, "c": 500}) == 1000
Without streaming, everything :: whole_answer({"a": (300, 0), "b": (200, 400), "c": (500, 2500)}) == 3900
Furthest above its target :: biggest_saving({"silence": 600, "model": 700}, {"silence": 300, "model": 600}) == "silence"
All fine :: biggest_saving({"a": 100}, {"a": 200}) is None
=== hint
`over = {s: ms - targets.get(s, ms) for s, ms in stages.items()}`, then the largest, if it is above 0.
=== solution
def first_sound(stages: dict[str, float]) -> float:
    return sum(stages.values())

def whole_answer(stages: dict[str, tuple[float, float]]) -> float:
    return sum(first + rest for first, rest in stages.values())

def biggest_saving(stages: dict[str, float], targets: dict[str, float]) -> str | None:
    over = {s: ms - targets.get(s, ms) for s, ms in stages.items()}
    worst = max(over, key=over.get, default=None)
    return worst if worst is not None and over[worst] > 0 else None
```

## What you have now

A budget that shows which stage is worth the work. In the experiment, you can move the numbers and see when it goes over a second.

One thing was assumed here: that text to speech can begin with a first piece. But how large does it have to be?

```play Your budget
look :: Which part is the longest? Speeding up any other one hardly helps.
pick setup = usual:A usual setup, big:A large model, hasty:Answers too early, tuned:Well tuned :: The system
===
silence, hear, model, speak = {"usual": (600, 300, 700, 200), "big": (600, 300, 2200, 200), "hasty": (150, 300, 700, 200), "tuned": (400, 150, 350, 100)}[setup]
from latency import first_sound, whole_answer, biggest_saving
import view
s = {"silence": silence, "speech to text": hear, "model": model, "text to speech": speak}
t = 0; lanes = []
for k, ms in s.items(): lanes.append((k, t, t + ms, f"{ms} ms")); t += ms
view.lanes(lanes, title="Milliseconds")
rest = {"silence": 0, "speech to text": 200, "model": 2500, "text to speech": 2000}
view.figures([("With streaming", f"{first_sound(s) / 1000:.2f} s", "good" if first_sound(s) <= 1000 else "bad"), ("Without", f"{whole_answer({k: (v, rest[k]) for k, v in s.items()}) / 1000:.1f} s", "bad")])
b = biggest_saving(s, {"silence": 400, "speech to text": 200, "model": 400, "text to speech": 150}); view.say(f"Work on this first: {b}." if b else "Within every target.")
```
