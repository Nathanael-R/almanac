---
title: A voice agent
level: Large
summary: In text chat, a two-second wait barely registers; on a phone call, one second of dead air feels broken. Build the real-time voice pipeline that detects speech, streams across stages, budgets every millisecond, and stops instantly when the caller interrupts.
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

## Where you see this in real products

Voice AI feels magical when conversation flows naturally, and painfully awkward the moment turn-taking or latency slips by a few hundred milliseconds:

- **Phone lines and hands-free assistants.** Airlines, clinics, banks, and restaurants deploy voice agents for scheduling and triage, while car dashboards, smart speakers, and live voice modes in chat apps rely on the same real-time audio loop.
- **Modular pipelines versus speech-to-speech models.** Many production systems chain specialized components together (Deepgram or Whisper for transcription, an LLM for reasoning, ElevenLabs or Cartesia for speech synthesis, all coordinated by LiveKit, Pipecat, or Vapi), while newer native audio models collapse those hops into one streaming model. Either way, turn detection and interruption handling still make or break the experience.

## What to look for on an engineering team

Skip the architecture slides on day one and ask to listen to **ten recordings of real customer calls**. Within twenty minutes you will hear edge cases no dashboard reveals: an impatient endpointing timer cutting off a caller halfway through reading an account number, awkward two-second silences, or an agent politely arguing with background TV noise. After listening, pull up the **p95 time from "caller finishes speaking" to "first audio byte played."** In voice AI, that single latency distribution *is* the user experience.

## Production stack, trade-offs, and what blows up

The pure-Python audio loop you build here processes prerecorded chunks offline; production voice stacks stream over **WebRTC** via **LiveKit Agents**, **Pipecat**, **Vapi**, or **Twilio Media Streams**, chaining streaming STT (**Deepgram**, **AssemblyAI**), fast LLMs, and TTS (**Cartesia**, **ElevenLabs**) or native speech-to-speech APIs (**OpenAI Realtime**, **Gemini Live**). Raw WebSockets are simpler on a server, yet WebRTC wins on real mobile and phone networks because UDP jitter buffers, echo cancellation, and packet-loss concealment avoid TCP head-of-line stalls.

- **Voice turn-taking collisions and broken barge-in:** Failing to immediately cancel in-flight LLM and TTS streams when VAD fires makes the agent talk over callers and argue with its own speaker echo.
- **Buffering full sentences before TTS:** Waiting for the full LLM reply instead of streaming clause-by-clause pushes time-to-first-audio past two seconds, causing callers to hang up.
- **Skipping regional colocation:** Routing audio across continents between telephony, STT, LLM, and TTS burns 400–600 ms on network hops before the model generates a single token.
