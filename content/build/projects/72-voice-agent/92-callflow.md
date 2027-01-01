---
title: Lead the call: three states
stage: The working program
file: callflow.py
gives: A call in which nobody waits and nobody is talked over
prod: LiveKit, Pipecat and Vapi are built around these same three states. When a caller complains that "it keeps interrupting me", you'd go and change one of the numbers in this file.
deep: ai-ux | orchestration
---
A call is always in one of three states. Each tenth of a second, a new loudness arrives, and you decide whether the state changes:

| State | What is happening | Next |
|---|---|---|
| **listening** | the caller has their turn | after speech and 600 ms of silence: thinking |
| **thinking** | the model is preparing the answer | after `think_ms`: speaking |
| **speaking** | the agent speaks | finished, or interrupted: listening |

This is called a **state machine**, and it is the clearest way to write something in which a lot can happen at any time. In each state, you ask only what is important there.

## Count how long it has lasted

"600 ms of silence" means 600 ms **without interruption**. So there are two counters. Each new sound sets the other one back to 0:

```python
voice = quiet = 0
for loud in [1, 1, 0, 0, 0, 1]:
    voice = voice + 100 if loud else 0
    quiet = 0 if loud else quiet + 100
    print(f"loud {loud}: voice {voice:3} ms, quiet {quiet:3} ms")
```

```output
loud 1: voice 100 ms, quiet   0 ms
loud 1: voice 200 ms, quiet   0 ms
loud 0: voice   0 ms, quiet 100 ms
loud 0: voice   0 ms, quiet 200 ms
loud 0: voice   0 ms, quiet 300 ms
loud 1: voice 100 ms, quiet   0 ms
```

If you forget to set it back, all the noises of the call add up. Three coughs in ten minutes then count as an interruption.

## A cough is not an interruption

While the agent speaks, the caller may cough, or say "mhm". Then it should go on. Only after 300 ms of voice is it a real interruption. This costs a little time, and saves many unnecessary breaks.

## If they go on speaking while you think

The caller pauses for breath, and the agent believes they have finished. While it is thinking, they go on. Then it goes back to listening, and nobody notices anything. That is much better than speaking over them.

You can see all of this in the events:

```python
from callflow import Call

def events(levels):
    call = Call(lambda turn: "One moment, please.")
    return [e for e in (call.frame(x) for x in levels) if e]

print(events([1] * 5 + [0] * 60))
print(events([1] * 5 + [0] * 14 + [1] * 3))
print(events([1] * 5 + [0] * 7 + [1] * 3))
```

```output
['heard', 'speaks', 'done']
['heard', 'speaks', 'interrupted']
['heard', 'goes on']
```

```predict
Q: Callers complain: "It constantly interrupts me while I am still thinking." Which number do you look at first?
- `think_ms`, the time for thinking >> It decides how long it takes afterwards.
+ The 600 ms of silence after which a turn is over >> For these people, the pause is too short. But if you make it longer, **every** answer comes later. So look at when it happens first.
- The 300 ms for an interruption >> That is about the caller interrupting the agent, and not the other way round.
```

```build
=== task
Two mistakes are in `Call`:

1. The counter `voice` never goes back to 0 when it is quiet.
2. After an interruption, the whole text is written into the `history`. Use `self.speaker.interrupted(...)`, which expects the time in seconds.
=== starter
from bargein import Speaker
from sentences import sentences

VOICE, END_OF_TURN, REAL_VOICE, MS_PER_LETTER = 0.2, 600, 300, 60

class Call:
    def __init__(self, answer, think_ms: int = 500):
        self.answer, self.think_ms = answer, think_ms
        self.state, self.at, self.voice, self.quiet, self.spoke = "listening", 0, 0, 0, False
        self.speaker, self.text, self.length, self.history, self.turn = Speaker(), "", 0, [], 0

    def _go(self, state: str, event: str) -> str:
        self.state, self.at = state, 0
        return event

    def frame(self, loud: float) -> str | None:
        self.at += 100
        self.voice = self.voice + 100 if loud > VOICE else self.voice
        self.quiet = 0 if loud > VOICE else self.quiet + 100
        if self.state == "listening":
            self.spoke = self.spoke or self.voice > 0
            if self.spoke and self.quiet >= END_OF_TURN:
                self.spoke = False
                return self._go("thinking", "heard")
        elif self.state == "thinking":
            if self.voice >= REAL_VOICE:
                self.spoke = True
                return self._go("listening", "goes on")
            if self.at >= self.think_ms:
                self.turn += 1
                self.text = self.answer(self.turn)
                self.length = 0
                for s in sentences([self.text]):
                    self.speaker.say(s, len(s) * MS_PER_LETTER / 1000)
                    self.length += len(s) * MS_PER_LETTER
                return self._go("speaking", "speaks")
        elif self.voice >= REAL_VOICE:
            self.history.append(self.text)
            self.spoke = True
            return self._go("listening", "interrupted")
        elif self.at >= self.length:
            self.history.append(self.text)
            self.speaker.queue = []
            return self._go("listening", "done")
        return None
=== lines
self.voice = self.voice + 100 if loud > VOICE else self.voice :: Counts all noises of the call together. Three coughs in ten minutes become an interruption.
self.history.append(self.text) :: Notes the whole answer, although the caller heard two words. Then it refers to things it never said.
=== check
Hears, thinks, speaks, finishes :: _call([1] * 5 + [0] * 60) == ["heard", "speaks", "done"]
Waits through a short pause :: _call([1] * 3 + [0] * 4 + [1] * 3 + [0] * 4) == []
Stops when the caller speaks :: _call([1] * 5 + [0] * 14 + [1] * 3)[-1] == "interrupted"
A cough does not stop it :: "interrupted" not in _call([1] * 5 + [0] * 14 + [1] + [0] * 5 + [1] + [0] * 5 + [1] + [0] * 60)
Remembers only what was heard :: _heard() == ("One mo...", True)
The caller goes on while it thinks :: _call([1] * 5 + [0] * 7 + [1] * 3) == ["heard", "goes on"]
Silence alone is no turn :: _call([0] * 50) == []
=== helpers
TEXT = "One moment. I will check your order for you."
def _run(ls, think=500): c = Call(lambda n: TEXT, think); return c, [e for e in (c.frame(x) for x in ls) if e]
def _call(ls): return _run(ls)[1]
def _heard():
    c, _ = _run([1] * 5 + [0] * 14 + [1] * 3); h = c.history[0]; return "One mo..." if TEXT.startswith(h.replace("...", "")) and len(h) < len(TEXT) and h else h, c.state == "listening"
=== hint
Keep `voice` and `quiet`, the length of the current stretch of each, in ms. Every change of state sets the clock of that state, `at`, to 0.
=== solution
from bargein import Speaker
from sentences import sentences

VOICE, END_OF_TURN, REAL_VOICE, MS_PER_LETTER = 0.2, 600, 300, 60

class Call:
    def __init__(self, answer, think_ms: int = 500):
        self.answer, self.think_ms = answer, think_ms
        self.state, self.at, self.voice, self.quiet, self.spoke = "listening", 0, 0, 0, False
        self.speaker, self.text, self.length, self.history, self.turn = Speaker(), "", 0, [], 0

    def _go(self, state: str, event: str) -> str:
        self.state, self.at = state, 0
        return event

    def frame(self, loud: float) -> str | None:
        self.at += 100
        self.voice = self.voice + 100 if loud > VOICE else 0
        self.quiet = 0 if loud > VOICE else self.quiet + 100
        if self.state == "listening":
            self.spoke = self.spoke or self.voice > 0
            if self.spoke and self.quiet >= END_OF_TURN:
                self.spoke = False
                return self._go("thinking", "heard")
        elif self.state == "thinking":
            if self.voice >= REAL_VOICE:
                self.spoke = True
                return self._go("listening", "goes on")
            if self.at >= self.think_ms:
                self.turn += 1
                self.text = self.answer(self.turn)
                self.length = 0
                for s in sentences([self.text]):
                    self.speaker.say(s, len(s) * MS_PER_LETTER / 1000)
                    self.length += len(s) * MS_PER_LETTER
                return self._go("speaking", "speaks")
        elif self.voice >= REAL_VOICE:
            self.history.append(self.speaker.interrupted(self.at / 1000))
            self.spoke = True
            return self._go("listening", "interrupted")
        elif self.at >= self.length:
            self.history.append(self.text)
            self.speaker.queue = []
            return self._go("listening", "done")
        return None
```

## What you have now

A whole conversation in three states. The big tools for voice agents are built around the same ones. And if somebody complains that it interrupts them, you know which number to look at.

In the experiment, make it faster and faster, until it starts cutting people off. Between these two lies your work.

```play Tune a call
look :: Shorter thinking feels better until the caller only paused for breath. Which event tells you that happened?
pick caller = polite:Waits for the answer, cuts:Interrupts, breath:Pauses, then goes on, cough:Coughs :: The caller
pick think = 200:200 ms, 700:700 ms, 1500:1500 ms :: The assistant thinks for
===
import view
from callflow import Call
sound = {"polite": [1] * 8 + [0] * 70, "cuts": [1] * 8 + [0] * 24 + [1] * 8 + [0] * 60, "breath": [1] * 6 + [0] * 9 + [1] * 8 + [0] * 60, "cough": [1] * 8 + [0] * 25 + [1] + [0] * 50}[caller]
c = Call(lambda n: "Your parcel is on its way. It arrives tomorrow before noon.", think)
rows, spans, start, state = [], [], 0, "listening"
for i, x in enumerate(sound):
    e = c.frame(x)
    if e: rows.append([f"{(i + 1) / 10:.1f} s", e])
    if c.state != state: spans.append((state, start, i + 1, "", "good" if state == "speaking" else "")); start, state = i + 1, c.state
spans.append((state, start, len(sound), "", ""))
view.lanes(spans, "State of the call")
view.table(["At", "Event"], rows)
view.message("The model believes it said", " / ".join(c.history) or "nothing")
```
