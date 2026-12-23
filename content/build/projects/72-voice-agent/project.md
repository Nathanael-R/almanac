---
title: A voice agent
level: Large
summary: On the phone, one second of silence feels broken. Build the parts that decide when to speak, how fast, and when to shut up.
teaches: Voice activity, end of turn, latency budgets, streaming between stages, barge-in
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

## Where you meet it

- **Phone lines** for bookings, support and banks. **Car and home** assistants. **Voice mode** in chat apps.
- **As parts**: Deepgram or Whisper to hear, ElevenLabs or Cartesia to speak, LiveKit, Pipecat or Vapi to hold it together. Or one model that does speech directly.

## If you join a team that uses it

Listen to ten real calls first. You will hear what no chart shows: people interrupted in the middle of a phone number, long silences, an agent that talks over a baby crying. Then find the time from "caller stops" to "agent starts", at p95. That one number is the product.
