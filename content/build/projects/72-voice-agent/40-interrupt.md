---
title: Barge-in: stop when they speak
stage: The parts that do the work
file: bargein.py
gives: An agent that listens while it talks
prod: When the caller talks over the agent, that's [[barge-in]]. People often forget to fix the transcript afterwards. If it still says "...and the fee is 50 euros", the agent thinks the caller heard the price when they didn't.
deep: multimodal | context-engineering
---
You are explaining something, and the other person says: "No, I meant Friday!" You stop in the middle of the word. An agent that calmly finishes its two sentences seems not to be listening at all. Interrupting is called [[barge-in]].

Two things have to happen. The first is obvious, the second is often forgotten.

## 1. Be quiet

Several sentences are waiting to be spoken. All of them must go, not only the current one. Otherwise the agent stops for a moment, and then calmly continues with the next.

## 2. Remember what was heard

The agent wanted to say: "Your table is booked for eight. The deposit is 50 euros." After "booked", the caller interrupts. What is in the memory now? If you store the whole text, the agent believes that the caller knows about the 50 euros. Later it says "as I mentioned", and there is an argument.

So work out what they heard. You know how long each sentence takes, and when the interruption came:

```python
at = 3.0
for sentence, seconds in [("Hello there.", 2.0), ("Your table is booked for eight.", 2.0)]:
    if at >= seconds:
        print("heard completely:", sentence)
    else:
        words = sentence.split()
        n = int(len(words) * at / seconds)
        print("heard", n, "of", len(words), "words:", " ".join(words[:n]))
        break
    at -= seconds
```

```output
heard completely: Hello there.
heard 3 of 6 words: Your table is
```

From `at`, the length of each sentence that was completely spoken is taken away. For the one that was cut off, the share of the time gives the share of the words. This is an estimate, but much better than nothing.

`int` cuts off everything after the decimal point, so it rounds down. If in doubt, assume that they heard **less**. Saying something twice is better than leaving something out.

```predict
Q: The caller interrupts at once, at second 0. What belongs in the memory?
- The first word >> It has not been spoken yet.
+ Nothing >> The agent has not said anything. In the memory there is an empty text, and it can begin again.
- The whole sentence, since it was planned >> What you wanted to say does not count.
```

```build
=== task
`interrupted(at)` returns everything that was planned, and the queue stays full.

1. Go through the sentences and take away their length from `at`. Return only what was heard. For a sentence that was cut off: the matching number of words, rounded down, and `...` after it. If it is no word at all, leave the sentence out.
2. Empty the queue.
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

## What you have now

An agent that listens while it speaks, and does not deceive itself about what the other person knows. This second part distinguishes good voice agents from irritating ones.

You have the four parts. In the second stage they work on a real recording.

```work Yusuf, call centre
"The agent interrupts old people all the time. Can we make it wait longer?"
- "Sure, two seconds for everybody." >> Then every call feels dead, for everybody.
+ "Yes, but let me look at when it happens. If it's while they read out numbers, I'll wait longer just there." >> The right pause depends on what is being said. A fixed number is a first version.
- "The model is too fast." >> The model is not the problem. The decision "they have finished" is.
```
