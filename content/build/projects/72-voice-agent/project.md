---
title: A voice agent
level: Large
summary: In a chat, nobody minds waiting two seconds. On the phone, one second of silence feels as if the line were dead. You build the part of a voice agent that decides when to speak, how to be fast, and when to be quiet.
teaches: Voice activity, the end of a turn, latency budgets, streaming between stages, interruptions
milestones: The parts that do the work :: It knows when to speak and when to stop | The working program :: It handles a whole call from a sound file
run: python run.py
brief: voice-agent
---
```play A phone call
look :: Too little patience interrupts the caller. Too much feels like a dead line.
pick patience = 600:Normal, 200:Impatient, 1500:Very patient :: The agent is
pick model = 500:Fast, 2000:Slow :: The model is
===
from listening import speech_parts
from latency import first_sound
from sounds import CALL
import view
parts = speech_parts(CALL, 0.2, patience // 100)
lanes = [("Caller", a / 10, b / 10, "speaks") for a, b in parts]
wait = first_sound({"silence": patience, "to text": 200, "model": model, "to speech": 150})
lanes += [("Agent", parts[-1][1] / 10 + wait / 1000, parts[-1][1] / 10 + wait / 1000 + 1.2, "answers")] if parts else []
view.lanes(lanes, title="Seconds")
view.figures([("The caller waits", f"{wait / 1000:.1f} s", "good" if wait <= 1000 else "bad")])
if len(parts) > 1: view.say("Too impatient: a short pause was taken for the end, and the agent cut the caller off.", "bad")
```

## What you will build

Somebody calls a restaurant. "I would like a table for... er... Thursday." A machine answers. If it speaks too early, it cuts the caller off at "er". If it waits too long, they ask: "Hello? Are you still there?" And if they say "No, Friday!" in the middle of its answer, it has to stop talking at once.

People do all this without thinking. A program has to be taught. You build this part: hear when somebody speaks, answer in under a second, stop when interrupted, and remember what the caller really heard.

What was said is not recognised here, and no voice is produced. For that there are finished models. The difficult part, which decides whether a conversation feels natural, lies in between, and that is what you write.

## Before you start

You need lists, functions and classes. You do not have to know anything about sound. Generators, functions with `yield`, are explained when you need them.

## How the lessons connect

1. **Listen** (lesson 1): when does somebody speak, and when are they finished?
2. **Be fast** (lessons 2 and 3): where does the time go, and how can you begin to speak early?
3. **Be polite** (lesson 4): stop when somebody interrupts.
4. **The program** (lessons 5 to 7): read real recordings, lead a whole call, and test it.

## Why this matters at work

Doctors' offices, airlines and restaurants let such agents answer the phone. Cars and loudspeakers have them too. Some systems consist of three models in a row: speech to text, a language model, text to speech. Others use one model that hears and speaks. In both cases, somebody has to decide whose turn it is.

If you join such a team, do not look at diagrams on the first day. Ask for ten recordings of real calls, and listen to them. After twenty minutes, you will know what goes wrong.

## In production

At work, the sound travels over WebRTC, and tools such as LiveKit Agents or Pipecat connect the parts. The most important number is the time from "the caller has finished" to "the first sound is heard". Don't look at the average, but at the slowest five percent ([[p95]]).

What goes wrong most often:

- **The agent does not stop.** It goes on speaking while the caller is speaking, or hears its own voice and answers itself.
- **It waits for the complete answer** before it begins to speak, and the caller hangs up.
- **The computers are far apart.** If the sound travels between continents, half a second is gone before any model has begun.
