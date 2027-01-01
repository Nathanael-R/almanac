---
title: Calling a model properly
part: Working with models
minutes: 17
summary: Messages, streaming, stop reasons, usage and errors. The ten lines everyone writes, and the forty they need.
book: 5:215-220; 4:177-179
terms: system prompt user prompt API latency cost messages
---
You know what happens inside a model. From this part on, the model is somebody else's computer, and you talk to it over the internet. The first call takes ten lines and works at once. Then a customer sends a long text, the answer is cut off in the middle, the provider has a bad afternoon, and the bill arrives. This chapter is about the lines that come after the first ten.

After this chapter you can:

- explain why a conversation gets more expensive with every turn
- read a reply properly, including how it ended
- decide which errors to repeat, and how often
- put all of it into one small function that every call goes through

You need Python functions and `try`/`except`. The calls themselves need an API key, so read them here and try them later on your own computer. The programs marked as runnable work without one.

## The shape of a request

You send a list of messages, and you get the next message back. That is the whole idea. Each message has a **role**, which says who is speaking: `user` for the person, `assistant` for the model. Next to the list stands the **system prompt**, your standing instructions for the whole conversation.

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

Read it from the top. `model` says which model you want. `max_tokens` is the longest answer you are willing to accept, and to pay for. The answer comes back in `reply.content`, and this surprises people: it is a *list*. A reply can contain text, and also hidden thinking or a request to use a tool, so the program picks out the parts that are text.

OpenAI, Google and others use other names for the same five things: an instruction, a list of messages, a limit, a reason for stopping, and a count of tokens. Learn them once, and you can read the documentation of any provider.

## What the server actually keeps

Suppose the user now asks: "And for part-timers?" You send only this question. The model has no idea what it is about, because the server has kept nothing of the first call.

So you send everything again: the first question, the first answer, and the new question. **A conversation exists only because your program repeats it every time.** The model does not remember. It rereads.

That has a price. With every turn there is more to reread, and you pay for all of it. The program below follows a chat of 40 turns, with questions of 60 tokens and answers of 300. The user types 2,400 tokens in all. How many do you think are billed?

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

It is 343,200, and almost all of them are repetitions. Look at the pattern as well: from turn 20 to turn 40 the number of turns doubles, and the billed input grows more than three times. The cost grows roughly with the *square* of the length.

There are two remedies. **Caching** makes the repeated part much cheaper, as you know from [the chapter on transformers](#/c/transformers). **Trimming** makes it shorter: you leave out the oldest messages. That sounds easy, and it has one catch. The list must still begin with a message from the user. Write it:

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

Some providers offer to store the conversation for you. That saves you sending it, but not necessarily paying for it. Read the page with the prices.

## Read four things on every response

Beginners read the text and ignore the rest. The rest is what you need when something goes wrong. Take four things from every reply:

1. **The content.** It is a list with parts of different kinds, as you saw.
2. **The stop reason.** Did it finish, was it cut off, does it want a tool, or did it decline? Each of these needs a different reaction. The next section goes through them.
3. **The usage.** The number of tokens in and out. Write it down for every request, together with the feature and the customer. You cannot reduce a bill if you cannot say where it comes from.
4. **The request ID.** If you ever have to complain to the provider, this is the first thing they ask for.

## Every way a reply can end

A reply that was cut off looks almost like a finished one. The text is there, the call succeeded, no error was raised. Only the stop reason tells you. So check it every time, *before* you use the text:

| Reason (names vary) | Meaning | Your code should |
|---|---|---|
| `end_turn` | Finished | Use it |
| `max_tokens` | Hit your limit | Never parse as complete. Raise the limit, or ask for less |
| `stop_sequence` | Reached a string you chose | Use it |
| `tool_use` | Wants you to run something | Run it, send the result back, call again |
| `refusal` | Declined by safety rules | Show a neutral message, log it, do not retry blindly |
| `pause_turn` or similar | Long server-side work paused | Send it back to continue |

The most common mistake is the second row. A program asks for a list as JSON, the answer hits the limit, and the list ends in the middle. If you are lucky, reading it fails. If you are unlucky, somebody "repaired" the brackets, and half of the data is missing without anybody noticing.

Write this as one function with a branch for each reason, and one for "anything else" that raises an error. Providers do add new reasons, and silence is the worst way to find out.

## Thinking and effort

Many current models think before they answer. As you know from [how models are made](#/c/how-models-are-made), this thinking consists of tokens. You usually do not see them, but three things follow from them:

- **You pay for them**, at the price of output.
- **They count towards `max_tokens`.** If a reply is empty and the reason is `max_tokens`, the thinking used up the whole limit. Raise it.
- **They delay the first visible word.** Show the person that something is happening.

How much a model thinks is controlled by an **effort** setting. Choose it for each feature: low for sorting, higher for planning and difficult code.

There is one trap in longer conversations. If a reply contained thinking or a tool call, send these parts back **unchanged** in the next turn. A program that rebuilds the history from the visible text alone gets strange errors, or an assistant that suddenly loses the thread.

## Stream anything a person waits for

An answer of 500 words takes perhaps ten seconds. If the screen stays empty for that time, people think it is broken. With **streaming**, the words arrive as they are written. The whole answer takes just as long, but the first word is there within a second.

```python Streaming
with client.messages.stream(
    model="claude-opus-5-6", max_tokens=16000,
    messages=[{"role": "user", "content": "Explain our leave policy."}],
) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
    final = stream.get_final_message()   # usage and stop reason live here
```

The loop prints each piece as it comes. The last line matters as much: the stop reason and the token count arrive only at the end, so fetch the final message even if you have shown all the text already.

Streaming has a price of another kind. An error can come after half the answer is on the screen, and you cannot check a complete answer before you show it. So stream where a person is waiting. Where a program reads the result, wait for the whole reply.

## Errors

Sooner or later a call fails. The question is always the same: **is it worth trying again?** The status code tells you.

| Status | Meaning | Do this |
|---|---|---|
| 400 | Your request is wrong | Fix the code. Never retry |
| 401, 403 | Key or permission | Alert someone |
| 429 | Too many requests or tokens | Back off, respect `retry-after` |
| 500, 529 | Provider trouble | Back off, then fall back |
| Timeout | Unknown: it may have run | Retry only if repeating is safe |

Two rows deserve a second look. A `400` means that your request is wrong. It will be just as wrong the next time, so repeating it only wastes time. And after a **timeout** you do not know whether the call ran or not. For a question this does not matter. For "send this email" it matters very much.

When you do try again, wait first, and wait longer each time: one second, two, four. This is **exponential backoff**. Add a little chance to each wait (**jitter**). Otherwise a thousand programs that failed together will also come back together.

Before you write such a loop, look at your SDK. Most already repeat failed calls a couple of times. Two layers that each try three times make nine calls:

```note pitfall Stacked retries turn a brief blip into a 9× storm
Most official SDKs automatically retry `429` and `5xx` errors twice. Wrap that client in your own three-attempt `tenacity` loop without jitter and every failing request fires up to 9 calls during an incident. That multiplied burst immediately burns through your tokens-per-minute quota and keeps your service stuck in `429` errors long after the provider recovers. Own retries in exactly one layer (set `max_retries=0` on the SDK), use exponential backoff with full jitter, and cap total wall-clock wait.
```

```note contexttrace Stateless history, SSE parsing, and status-aware retries
In **Chat client**, three modules show the boundary between your app and a stateless API. `conversation.py` (`Chat.send`) resends the entire `messages` list on every turn and appends the assistant reply only after a call succeeds. `sse.py` (`read_stream`) parses `data: ` lines, yields `delta` text, and raises on truncated streams or `max_tokens` cut-offs. `calling.py` (`call`) retries only `429` and `5xx` errors, respecting `wait` headers, a pattern **LLM gateway** hardens with `errors.py` (`can_retry`) and deadline-bounded jitter in `retry.py` (`with_retries`).
```

## Rate limits

The `429` in the table deserves a section to itself, because you will meet it as soon as your product has users. Providers limit how much you may ask for: requests per minute *and* tokens per minute, often separately for input and output. The headers of each reply tell you what is left.

Three habits keep you out of trouble:

1. **Slow down before you hit the wall.** Count your own requests and wait a little, instead of running into a storm of refusals.
2. **Keep the night job away from the customers.** If both share one limit, the job that sorts 50,000 old documents will block the person who has a question now. Use separate keys or projects.
3. **Find out whether cached tokens count.** With some providers they do not. Then caching not only saves money, it also lets you serve more people.

## Timeouts are three numbers, not one

How long should you wait before you give up? Suppose you say 30 seconds. A good long answer that needs 40 seconds is killed just before the end, and you pay for it. At the same time, a connection that died in the first second keeps your user waiting for another 29.

One number cannot do both. So use three:

- **Connecting:** a few seconds. If the server cannot be reached, find out quickly.
- **The first token:** depends on the length of the prompt and on the thinking. Measure what 99% of your requests need, and add some room.
- **Between two tokens:** if a stream has been silent for 20 or 30 seconds, it is probably dead.

The third number needs streaming. That is one more reason to stream long answers, even if nobody is watching.

## Batch what nobody is waiting for

Not every call has a person at the other end. Sorting last year's tickets, running your test cases, writing summaries at night: it does not matter whether these are done in a second or in an hour.

For this, most providers offer a **batch** service. You hand in a file with many requests, and collect the results later, usually within a day at the latest. The price is about half. It also has its own limits, so it does not take anything away from your customers.

Whichever way you call a model, you need a key, and the key is as good as money:

```note production Keys
Keep API keys on the server, one per environment, with a spending limit on each. A key in a browser bundle or mobile app is public within hours.
```

## The parts of a good wrapper

You now have a list of things that every call needs: a limit, a timeout, a check, a log entry. If each programmer adds them in each place, some will be forgotten. So write **one function, and let every call go through it**:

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

Look at what it does, and at how little that is. The model comes from the configuration, so you can change it in one place. There is a time limit for each feature. Success and failure are both recorded, with the time they took. And the reply is handed back unchanged.

You will find a layer like this in every company. Resist turning it into a framework. If a colleague cannot read it in five minutes, they will go around it, and then it is worth nothing.

## What to remember

- The server remembers nothing. You send the whole conversation each time, and pay for it each time.
- Check the stop reason before you use the text.
- Repeat `429` and `5xx`, with growing pauses. Never repeat a `400`. Repeat in one layer only.
- Stream for people. Batch what nobody is waiting for.
- Let every call go through one small function that sets limits and writes everything down.

`model=` was a single line in this chapter. [The next one](#/c/choosing-a-model) is about what to write there. To build all of this, take [the chat client](#/b/chat-client), and later [the gateway](#/b/llm-gateway).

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
