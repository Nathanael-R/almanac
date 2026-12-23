---
title: Stop when they speak
stage: The parts that do the work
file: bargein.py
gives: An agent that listens while it talks
prod: Called [[barge-in]]. The part people forget is the history: if the agent believes it said "...and it costs 50 euros", but was cut off before that, it will be sure the caller knows the price.
deep: multimodal | context-engineering
---
You speak over a person, and they stop. An agent must do the same: stop the sound, throw away what was waiting, and remember **only what the caller really heard**.

```build
=== task
`say` adds a sentence and its length in seconds to the queue. `interrupted(at)` is called with the seconds since the start: return the text that was heard, and empty the queue. A sentence cut in the middle keeps the matching share of its words, rounded down, plus `...`.
=== starter
class Speaker:
    def __init__(self):
        self.queue = []

    def say(self, sentence: str, seconds: float) -> None:
        self.queue.append((sentence, seconds))

    def interrupted(self, at: float) -> str:
        return " ".join(s for s, _ in self.queue)
=== lines
return " ".join(s for s, _ in self.queue) :: Everything that was *planned*, not what was heard. And the queue is still full: the agent goes on talking after "stop!". Go through the sentences and subtract their length from `at`.
=== check
Only what was heard :: _i(2.0) == "Hello there."
Cut in the middle :: _i(3.0) == "Hello there. Your table is..."
The rest is thrown away :: _empty()
Interrupted at once :: _i(0) == ""
After the end, all was heard :: _i(99) == "Hello there. Your table is booked for eight."
=== helpers
def _s():
    s = Speaker(); s.say("Hello there.", 2.0); s.say("Your table is booked for eight.", 2.0); return s
def _i(t): return _s().interrupted(t)
def _empty():
    s = _s(); s.interrupted(1); return s.queue == [] and s.interrupted(5) == ""
=== hint
For a cut sentence: `words = sentence.split()`, `n = int(len(words) * at / seconds)`. Six words, half the time: three.
=== solution
class Speaker:
    def __init__(self):
        self.queue = []

    def say(self, sentence: str, seconds: float) -> None:
        self.queue.append((sentence, seconds))

    def interrupted(self, at: float) -> str:
        heard = []
        for sentence, seconds in self.queue:
            if at >= seconds:
                heard.append(sentence)
            else:
                words = sentence.split()
                n = int(len(words) * at / seconds)
                if n:
                    heard.append(" ".join(words[:n]) + "...")
                break
            at -= seconds
        self.queue = []
        return " ".join(heard)
```

```work Yusuf, call centre
"The agent interrupts old people all the time. Can we make it wait longer?"
- "Sure, two seconds for everybody." >> Then every call feels dead, for everybody.
+ "Yes, but let me look at when it happens. If it's while they read out numbers, I'll wait longer just there." >> The right pause depends on what is being said. A fixed number is a first version.
- "The model is too fast." >> The model is not the problem. The decision "they have finished" is.
```
