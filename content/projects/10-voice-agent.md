---
title: Realtime voice agent
level: Advanced
time: 2 to 3 weeks
summary: A phone-style assistant that replies in under a second and copes with interruptions.
needs: multimodal, tool-use, cost-and-latency, inference
book: 9:412-419; 6:275-281
terms: latency streaming audio voice time to first token real-time
---
Call a friend and count how long they wait before they answer a question. It is usually less than half a second. Now build a phone assistant from a speech recogniser, a model and a synthetic voice, one after another. It answers after four seconds. By then the caller has said "Hello? Are you still there?", and both of them are talking at once.

When you have finished, you can:

- start a spoken answer in under a second
- tell a pause for thought from the end of a sentence
- stop when somebody interrupts, and remember what they really heard
- make a booking by voice that cannot be wrong without anybody noticing

Build [A voice agent](#/b/voice-agent) in the app first. It works with prepared pieces of sound. Here a real microphone, a real network and real people are added. The theory is in [audio and images](#/c/multimodal), [tool use](#/c/tool-use), [cost and latency](#/c/cost-and-latency) and [inference](#/c/inference).

## What you are building

You are building a voice assistant that books appointments. It must understand people in a noisy room, answer quickly, stop when it is interrupted, and never invent a free slot.

All of this has to fit into a tight budget of time. This is what it looks like, from the moment the caller stops speaking to the moment they hear something:

```flow The budget: about 800 ms from silence to sound
End of speech | 200 to 300 ms -> Transcript | 100 ms -> First sentence from the model | 300 ms -> First audio | 100 ms
```

Most of the 800 milliseconds are gone before the model has written its first sentence. So you cannot win this by choosing a faster model alone. Every box has to do its part.

## Follow one turn

A turn is one thing the caller says and the answer to it. In this one the caller says: "Can I come in… on Tuesday morning?"

1. The detector hears speech. State: `listening`.
2. "Can I come in", and a pause of 400 ms. The words sound unfinished, so the agent waits.
3. "on Tuesday morning?" and a pause. This sounds complete. State: `thinking`.
4. The model starts. It wants to call `find_slots("Tuesday", "morning")`. A fixed sentence, "Let me check Tuesday", plays at once.
5. The tool returns 9:30 and 11:00. The first sentence goes to the voice before the second is written. State: `speaking`.
6. At "I have nine thirty, or el—" the caller says "Nine thirty". The sound stops, and the model is cancelled.
7. The history gets `I have nine thirty, or [interrupted]`. The model knows that 11:00 was never offered.
8. The agent holds the slot, reads back the name and time, waits for "yes", and only then confirms.

Steps 2 and 6 are the difficult ones. A person does both without thinking.

## Every part, and why it exists

Compared with a chat, this system has more parts, and they all run at the same time. Look closely at the second and third rows. They sound alike, and mixing them up is the most common beginner's mistake: "somebody is speaking" and "somebody has finished" are different questions.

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

Keep this state in one place. If two parts each have their own idea of it, the agent will talk while it believes that it is listening.

## How the stages connect

You begin with a version that is correct and slow, and make it quick and polite.

1. **Measure.** You know where the seconds go.
2. **Stream.** The answer begins within a second.
3. **Turns.** It no longer cuts people off.
4. **Interruption.** People can cut *it* off.
5. **Tools.** It can book, without silence and without mistakes.
6. **The real world.** It works for people who are not you.

Stage 2 makes stage 3 harder: a fast agent interrupts people sooner. That is why they come in this order, and why you will go back and forth between them.

## Stage 1: Measure a slow version

Build the obvious version first, with one step after another. It will feel terrible, and that is useful, because you will know exactly what each improvement brings.

1. Record until the person presses a key.
2. Turn the recording into text, send the text to the model, turn the whole answer into sound, and play it.
3. Write down the time at the beginning and end of each step.
4. Do this for 20 questions. Look at the slow cases, and not only at the middle.

**Finished when** you have a chart of where several seconds go.

## Stage 2: Stream everything

Your chart shows that every step waits for the one before it to finish completely. It does not have to. While the person is still speaking, the first words can already be recognised. And while the model is writing its second sentence, the first can already be heard.

1. Send the sound in small pieces over WebRTC or a WebSocket.
2. Recognise the speech while the person talks.
3. Give the model's text to the voice sentence by sentence.

For the third point you need to notice where a sentence ends, while the text arrives in arbitrary pieces. What should this program say first?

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

"I have two slots." comes out as soon as it is complete, long before the last word is written. The second sentence arrived in three pieces, and it is held back until its full stop, so the voice never reads half a thought.

Now test it with "Dr. Bello costs 3.50." and find the bug. Speech needs its own rules for abbreviations.

**Finished when** the median reply begins within a second.

## Stage 3: Turns

It is fast now, and it has become rude. Somebody says "My number is 0 8 0… 3", and the agent answers in the middle of it. It took the pause for the end.

Silence alone is a poor signal, because people pause to think. But what was said before the pause tells you a lot. "My number is" is not a finished sentence.

1. Detect speech and silence with a small voice detector.
2. At each pause, ask whether the words so far sound complete.
3. Answer quickly after a complete sentence, and wait longer after an unfinished one.
4. If the agent has just asked for a number or a name, wait longer still.

**Finished when** ten people can say a phone number with pauses and are not cut off.

## What did they really hear?

The other direction is harder than it looks. The agent is speaking, and the caller interrupts. Stopping the sound is easy. But what does the agent remember having said?

The model had already written three offers. The voice had turned them into sound, and some of that sound was waiting in the caller's device, not yet played. In the program, the three pieces take until millisecond 1100, 1800 and 3200. The caller interrupts at 1500, 2000 or 2600. What did they hear in each case?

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

At 1500 the agent was already saying "or eleven", and still only "I have nine thirty" counts as heard. The last 150 ms were not played yet, and a word that was cut off in the middle was not understood.

This is an estimate by time. Many speech services also return the time of every word, which is better. Now imagine the history without this step. The caller says "the second one", and the model books a time that nobody heard.

## Stage 4: Interruption

Build this into your agent. Three things must happen almost at once.

1. Stop the sound immediately, and empty everything that is waiting to be played.
2. Cancel the model and the voice. Otherwise they go on working, and you go on paying.
3. Put into the history **only what was actually heard**, as in the program above.

Then decide what counts as an interruption. A cough does not, and neither does "mm-hm", which means "go on". A good start is to ignore very short sounds.

Your own loudspeaker is a trap too. If the microphone hears the agent's voice, the agent will interrupt itself. You need echo cancellation, which browsers have built in.

**Finished when** you interrupt it in mid-list and its next reply makes sense.

## Stage 5: Tools without dead air

The conversation flows. Now the agent should do something, and bookings take a moment. In a chat a small wheel turns. On the phone, silence means that the line is dead.

1. Say a fixed sentence, such as "Let me check Tuesday", while the tool runs.
2. Hold the slot for a minute before you ask for confirmation. Otherwise another caller can take it while this one is thinking.
3. Read back the name, the date and the numbers, and wait for a clear "yes". "Fifteen" and "fifty" sound alike.
4. Let the database make sure that a slot is booked only once, with a unique rule, and not the model.

**Finished when** a double booking is impossible, even with two calls at the same moment.

## Stage 6: The real world

It works when you speak to it, in a quiet room, in your own accent. You are the worst possible test person, since you know what it can do.

1. Test different accents, background noise, a bad connection, long silence, and two people speaking at once.
2. Test a caller who asks for a person. That must always be possible.
3. Write down the success rate for each condition. An average of 90% can hide that it works half as well for one accent, and that is unfair to real people.
4. Say at the beginning that the caller is speaking with an AI, and follow the recording law where the caller lives.

**Finished when** you have success rates per condition, not one average.

## Decisions you will have to defend

The first row will be asked most often, because models that turn speech directly into speech sound impressive. Listen to one, and then try to find out why it made a mistake.

| Question | Start with | Change when |
|---|---|---|
| Three separate models, or one speech-to-speech model? | Separate: you can read, test and replace each | Natural feel matters more than control |
| How long to wait after silence? | A little longer after unfinished sentences | Your data shows cut-offs or slow turns |
| Which number do you watch? | 95th percentile of silence before the reply | The median hides the calls people hang up on |
| Largest model? | The fastest that passes your scenarios | Tools and rules fail with it |

## What breaks in production

You have met the first two of these during the stages. The other two appear only with many callers, so you need to watch for them.

| Failure | Why | Defence |
|---|---|---|
| It answers itself | Echo from the speaker | Echo cancellation |
| Fifteen heard as fifty | Similar sounds | Read back, offer the keypad |
| Slow at busy times | Shared model capacity | Reserve capacity, prefer the fast model |
| Cost climbs on silent calls | Nobody hangs up | Silence limit |

## Dropped into a system like this at work

Call the company's own assistant before the first meeting, and interrupt it. Then ask:

- What is the 95th percentile from the end of speech to the first sound? In other words, how long do the slowest 5% wait at least?
- How often is the agent interrupted?
- How often do callers ask for a person?
- Is accuracy measured by accent?

Many interruptions are a sign that it talks too long, or too late.

## What to remember

- A reply within a second is possible only if every step streams.
- "Somebody is speaking" and "somebody has finished" are two questions.
- The history must contain what the caller heard, not what the model wrote.
- Hold, read back, confirm. Let the database prevent double bookings.
- Measure the slow calls and the unusual voices, not the average.

Speed often depends on a smaller model. In the next brief you train one, run it yourself, and find out whether that was worth it: [Tune and serve your own model](#/p/tune-and-serve).

```quiz
Q: The caller interrupts half-way through a sentence. What goes in the conversation history?
- The full sentence
+ Only the part that was played
- Nothing
> The history must match what the caller heard, or later replies will refer to things that were never said.
```
