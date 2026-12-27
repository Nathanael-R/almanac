---
title: Calling a model properly
part: Working with models
minutes: 14
summary: Messages, streaming, stop reasons, usage and errors. The ten lines everyone writes, and the forty they need.
book: 5:215-220; 4:177-179
terms: system prompt user prompt API latency cost messages
---
## The shape of a request

A chat model takes a list of messages and returns the next one. It remembers nothing between calls. A conversation exists only because you send the whole history every time.

```python The smallest useful call
import anthropic
client = anthropic.Anthropic()      # reads ANTHROPIC_API_KEY

reply = client.messages.create(
    model="claude-opus-5-6",
    max_tokens=16000,
    system="You answer questions about the staff handbook in one or two sentences.",
    messages=[{"role": "user", "content": "How much annual leave do I get?"}],
)
for block in reply.content:         # a list: text, thinking, tool calls
    if block.type == "text":
        print(block.text)
print(reply.stop_reason, reply.usage.input_tokens, reply.usage.output_tokens)
```

OpenAI, Google and others differ in names but not in ideas: a system instruction, a message list, a token limit, a stop reason and a usage count.

## Read four things on every response

1. **Content**, which can hold several blocks of different types.
2. **Stop reason**. Finished, cut off by the limit, wants a tool, or declined. Each needs different handling.
3. **Usage**. Log it per request, with the feature and customer. You cannot reduce a bill you cannot break down.
4. **Request ID**. Support teams need it.

## Stream anything a person waits for

Total time does not change, but the reader sees words within a second instead of a blank screen.

```python Streaming
with client.messages.stream(
    model="claude-opus-5-6", max_tokens=16000,
    messages=[{"role": "user", "content": "Explain our leave policy."}],
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
    final = stream.get_final_message()   # usage and stop reason live here
```

Streaming moves some problems. An error can arrive after you have shown half an answer, and you cannot check a full reply before displaying it.

## Errors

| Status | Meaning | Do this |
|---|---|---|
| 400 | Your request is wrong | Fix the code. Never retry |
| 401, 403 | Key or permission | Alert someone |
| 429 | Too many requests or tokens | Back off, respect `retry-after` |
| 500, 529 | Provider trouble | Back off, then fall back |
| Timeout | Unknown: it may have run | Retry only if repeating is safe |

Official SDKs already retry the retryable ones a couple of times. Check before adding your own loop, or two layers of three retries become nine calls.

```note pitfall Stacked retries turn a brief blip into a 9× storm
Most official SDKs automatically retry `429` and `5xx` errors twice. Wrap that client in your own three-attempt `tenacity` loop without jitter and every failing request fires up to 9 calls during an incident. That multiplied burst immediately burns through your tokens-per-minute quota and keeps your service stuck in `429` errors long after the provider recovers. Own retries in exactly one layer (set `max_retries=0` on the SDK), use exponential backoff with full jitter, and cap total wall-clock wait.
```

```note contexttrace Stateless history, SSE parsing, and status-aware retries
In **Chat client**, three modules show the boundary between your app and a stateless API. `conversation.py` (`Chat.send`) resends the entire `messages` list on every turn and appends the assistant reply only after a call succeeds. `sse.py` (`read_stream`) parses `data: ` lines, yields `delta` text, and raises on truncated streams or `max_tokens` cut-offs. `calling.py` (`call`) retries only `429` and `5xx` errors, respecting `wait` headers, a pattern **LLM gateway** hardens with `errors.py` (`can_retry`) and deadline-bounded jitter in `retry.py` (`with_retries`).
```

```exercise A conversation that does not grow forever
Write `trim(messages, budget)`. Keep the newest messages whose combined `tokens` fit in `budget`, in their original order, and make sure the first one kept is from the user.
=== starter
def trim(messages, budget):
    return messages

chat = [
    {"role": "user", "tokens": 50}, {"role": "assistant", "tokens": 200},
    {"role": "user", "tokens": 30}, {"role": "assistant", "tokens": 120},
    {"role": "user", "tokens": 40},
]
print(trim(chat, 200))
=== check
Keeps the newest that fit :: trim(chat, 200) == chat[2:]
Never starts with the assistant :: trim(chat, 165) == chat[4:]
Keeps everything when there is room :: trim(chat, 9999) == chat
=== hint
Walk backwards, adding tokens until the next message would go over budget. Then drop messages from the front while the first one is from the assistant.
=== solution
def trim(messages, budget):
    kept, used = [], 0
    for m in reversed(messages):
        if used + m["tokens"] > budget:
            break
        kept.insert(0, m)
        used += m["tokens"]
    while kept and kept[0]["role"] != "user":
        kept.pop(0)
    return kept

chat = [
    {"role": "user", "tokens": 50}, {"role": "assistant", "tokens": 200},
    {"role": "user", "tokens": 30}, {"role": "assistant", "tokens": 120},
    {"role": "user", "tokens": 40},
]
print(trim(chat, 200))
```

## Batch what nobody is waiting for

Most providers run asynchronous batches at about half price. Evaluations, backfills and nightly classification belong there.

```note production Keys
Keep API keys on the server, one per environment, with a spending limit on each. A key in a browser bundle or mobile app is public within hours.
```

## What the server actually keeps

Nothing, in the basic API. So every turn sends everything before it, and the cost of a conversation grows with the *square* of its length.

```python run What a long chat costs
per_turn_user, per_turn_reply, system = 60, 300, 1500
price_in, price_out = 4 / 1e6, 20 / 1e6
history = total_in = total_out = 0
for turn in range(1, 41):
    total_in += system + history + per_turn_user
    total_out += per_turn_reply
    history += per_turn_user + per_turn_reply
    if turn in (1, 10, 20, 40):
        print(f"turn {turn:2d}: input so far {total_in:7,} tokens, cost ${total_in * price_in + total_out * price_out:.3f}")
print("words the user typed:", 40 * per_turn_user, "tokens. Input billed:", f"{total_in:,}")
```

Caching makes the repeated part much cheaper. Trimming and summarising make it shorter. Some providers also offer stored conversations or agent sessions, which save you sending the text but do not necessarily save you paying for it. Read the pricing page.

## Every way a reply can end

| Reason (names vary) | Meaning | Your code should |
|---|---|---|
| `end_turn` | Finished | Use it |
| `max_tokens` | Hit your limit | Never parse as complete. Raise the limit, or ask for less |
| `stop_sequence` | Reached a string you chose | Use it |
| `tool_use` | Wants you to run something | Run it, send the result back, call again |
| `refusal` | Declined by safety rules | Show a neutral message, log it, do not retry blindly |
| `pause_turn` or similar | Long server-side work paused | Send it back to continue |

Write this as one function with an `else` branch that raises. New reasons do get added, and silence is the worst way to find out.

## The parts of a good wrapper

You will write a thin layer around the SDK in every company. It should do exactly these things:

```python One place through which every call goes
async def complete(self, *, feature, messages, system, model=None, max_tokens=8000, **options):
    model = model or self.settings.models[feature]          # choice lives in configuration
    started = time.monotonic()
    try:
        async with asyncio.timeout(self.settings.time_limits[feature]):
            reply = await self.client.messages.create(
                model=model, system=system, messages=messages, max_tokens=max_tokens, **options)
    except Exception as e:
        self.record(feature, model, error=type(e).__name__, ms=ms_since(started))
        raise
    self.record(feature, model, usage=reply.usage, stop=reply.stop_reason,
                request_id=reply._request_id, ms=ms_since(started))
    return reply
```

Resist turning it into a framework. If a colleague cannot read it in five minutes, it will be bypassed.

## Timeouts are three numbers, not one

- **Connect:** a few seconds. If the server cannot be reached, find out fast.
- **First token:** depends on prompt length and thinking. Measure your 99th percentile and add some room.
- **Between tokens:** if a stream is silent for 20 or 30 seconds, it is probably dead.

A single total limit of 30 seconds kills healthy long answers and is far too patient with dead connections. For very long outputs without streaming, idle connections may be closed by something in between, which is another reason to stream.

## Rate limits

Limits usually apply to requests per minute *and* to tokens per minute, input and output separately. Responses carry headers with what remains. Three habits:

1. **Slow down before you hit the wall.** A client-side limiter beats a storm of 429s.
2. **Keep interactive and batch traffic apart**, with separate keys or projects. Otherwise the nightly job blocks your customers.
3. **Know whether cached tokens count.** With some providers they do not, so caching also raises your real capacity.

## Thinking and effort

Reasoning models spend hidden tokens before the visible answer. You pay for them as output, they count towards the output limit, and they delay the first visible word. If a reply is empty with the reason "max tokens", the thinking used it all. Set effort per feature: low for classification, higher for planning and hard code. Show the person that something is happening.

When a conversation includes thinking or tool blocks, send them back **unchanged**. Rebuilding the history from just the visible text is a common cause of errors and of an agent that suddenly loses the thread.

```quiz
Q: How does a chat model remember what you said three turns ago?
- The provider stores your session
+ Your code sends the earlier turns again
- It learns from each conversation
> The basic API is stateless. This is why long chats cost more per turn, and why trimming and caching matter.

Q: You get a 400 error. Should you retry?
- Yes, with backoff
+ No, the same request will fail again
- Yes, with a different key
> A 400 means the request itself is invalid. Retrying wastes time and hides the bug.

Q: A reply arrives with an empty text and the stop reason "max tokens". What happened?
- The model refused
+ Hidden reasoning used the whole output limit
- The network failed
> Thinking counts as output. Raise the limit or lower the effort.

Q: Your nightly classification job causes errors for live users at 2 a.m. What is the cleanest fix?
+ Give the job its own limits, or move it to the batch API
- Retry the live requests more often
- Run it at noon
> They share a quota. Separate them, and let patient work wait.
```
