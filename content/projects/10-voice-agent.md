---
title: Realtime voice agent
level: Advanced
time: 2 to 3 weeks
summary: A phone-style assistant that replies in under a second and copes with interruptions.
needs: multimodal, tool-use, cost-and-latency, inference
book: 9:412-419; 6:275-281
terms: latency streaming audio voice time to first token real-time
---
## What you are building

A voice assistant that books appointments. It must hear in noise, reply quickly, stop when interrupted, and never invent a free slot.

```flow The budget: about 800 ms from silence to sound
End of speech | 200 to 300 ms -> Transcript | 100 ms -> First sentence from the model | 300 ms -> First audio | 100 ms
```

## Stage 1: Measure a slow version

Record, transcribe, ask, synthesise and play, one after another. Log the time of each step.

**Finished when** you have a chart of where several seconds go.

## Stage 2: Stream everything

Send audio in small pieces over WebRTC or a WebSocket. Transcribe while the person talks. Send the model's text to speech synthesis sentence by sentence.

```python run Sentences as soon as they are complete
import re
def sentences(tokens):
    buffer = ""
    for t in tokens:
        buffer += t
        while (m := re.search(r"[.!?](?=\s)", buffer)):
            yield buffer[:m.end()].strip()
            buffer = buffer[m.end():]
    if buffer.strip():
        yield buffer.strip()

for s in sentences(["I have ", "two slots. ", "Tuesday at ", "9:30, or ", "Friday at 2. ", "Which suits you?"]):
    print("speak:", s)
```

Test it with "Dr. Bello costs 3.50." and find the bug. Speech needs its own rules for abbreviations.

**Finished when** the median reply begins within a second.

## Stage 3: Turns

Silence alone is a poor signal, because people pause to think. Combine voice activity with whether the sentence sounds complete.

**Finished when** ten people can say a phone number with pauses and are not cut off.

## Stage 4: Interruption

When the caller speaks, stop the audio at once, cancel generation, and record in the history **only what was actually heard**. Otherwise the model believes it said things nobody heard.

**Finished when** you interrupt it in mid-list and its next reply makes sense.

## Stage 5: Tools without dead air

Bookings take a moment. Say "Let me check Tuesday" while the tool runs. Read back names, dates and numbers before saving. Hold the slot during confirmation, so two callers cannot book it.

**Finished when** a double booking is impossible, even with two calls at the same moment.

## Stage 6: The real world

Test accents, background noise, bad connections, silence, two speakers, and a caller who asks for a person. Say at the start that it is an AI, and follow the recording law where the caller lives.

**Finished when** you have success rates per condition, not one average.

## Every part, and why it exists

| Part | Does | Rule |
|---|---|---|
| Transport | Moves small pieces of audio both ways | WebRTC copes with lost packets. A WebSocket stalls until they are sent again |
| Voice activity detector | "Someone is speaking" in milliseconds | Runs all the time, so it must be tiny |
| Turn detector | "They have *finished*" | Different question from the one above |
| Speech to text | Partial text, then final text | Act early on partials, commit only on finals |
| Model | Short spoken sentences, tools | Tell it that it is being heard: no lists, no links |
| Text to speech | Text pieces in, audio out | Takes numbers and names through your own spelling rules |
| Playback tracker | Which words were really heard | The truth for the history after an interruption |
| Session state | `listening`, `thinking`, `speaking` | One owner. Most strange behaviour is two parts disagreeing on this |

```flow
listening -> thinking -> speaking -> listening | an interruption goes straight back here
```

## Follow one turn

The caller says "Can I come in… on Tuesday morning?"

1. The detector hears speech. State: `listening`.
2. "Can I come in" and a pause of 400 ms. The words sound unfinished, so the turn detector waits.
3. "on Tuesday morning?" and a pause. This sounds complete. State: `thinking`.
4. The model starts. It wants `find_slots("Tuesday", "morning")`. A fixed "Let me check Tuesday" plays at once.
5. The tool returns 9:30 and 11:00. The first sentence goes to speech before the second is written. State: `speaking`.
6. At "I have nine thirty, or el—" the caller says "Nine thirty". Audio stops, generation is cancelled.
7. The history gets `I have nine thirty, or [interrupted]`. The model knows that 11:00 was never offered.
8. `hold_slot(9:30)`, read back the name and time, wait for "yes", then `confirm`.

## What did they really hear?

```python run Cut the history at the interruption
spoken = [("I have nine thirty,", 0, 1100), ("or eleven,", 1100, 1800), ("or two in the afternoon.", 1800, 3200)]

def heard(pieces, stopped_at, buffered=150):
    """Audio sent in the last moments was still in the caller's buffer and never played."""
    cut = stopped_at - buffered
    out = []
    for text, start, end in pieces:
        if end <= cut:
            out.append(text)
        elif start < cut:
            words = text.split()
            out.append(" ".join(words[:int(len(words) * (cut - start) / (end - start))]))
            break
    return " ".join(w for w in out if w) + " [interrupted]"

for t in (1500, 2000, 2600):
    print(t, "ms:", heard(spoken, t))
```

This estimates by time. Many speech services return the time of every word, which is better. Now imagine the history without this step: the caller says "the second one", and the model books a time nobody heard.

## Decisions you will have to defend

| Question | Start with | Change when |
|---|---|---|
| Three separate models, or one speech-to-speech model? | Separate: you can read, test and replace each | Natural feel matters more than control |
| How long to wait after silence? | A little longer after unfinished sentences | Your data shows cut-offs or slow turns |
| Which number do you watch? | 95th percentile of silence before the reply | The median hides the calls people hang up on |
| Largest model? | The fastest that passes your scenarios | Tools and rules fail with it |

## What breaks in production

| Failure | Why | Defence |
|---|---|---|
| It answers itself | Echo from the speaker | Echo cancellation |
| Fifteen heard as fifty | Similar sounds | Read back, offer the keypad |
| Slow at busy times | Shared model capacity | Reserve capacity, prefer the fast model |
| Cost climbs on silent calls | Nobody hangs up | Silence limit |

## Dropped into a system like this at work

Ask: what is the 95th percentile from end of speech to first sound? How often is it interrupted? How often do callers ask for a person? Is accuracy measured by accent?

```quiz
Q: The caller interrupts half-way through a sentence. What goes in the conversation history?
- The full sentence
+ Only the part that was played
- Nothing
> The history must match what the caller heard, or later replies will refer to things that were never said.
```
