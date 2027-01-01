---
title: Context engineering
part: Working with models
minutes: 13
summary: Decide what the model sees on every call: what goes in, in which order, and what gets thrown away.
book: 5:218-224; 6:300-305
terms: context length context efficiency memory prompt caching
---
A good prompt is only a small part of what a model reads. In a real product, your instructions stand next to tool descriptions, documents from a search, and forty earlier messages. Somebody has to decide what goes in, in which order, and what is thrown away. If you do not, chance does. This work is called **context engineering**.

After this chapter you can:

- see why an answer was bad although the model is good
- arrange a prompt so that most of it can be cached
- give each part of the context a limit, and know what was dropped
- shorten a long conversation without losing the rules the user gave

You need to know what tokens are and roughly what they cost, from [the chapter on tokens](#/c/tokens).

## The window is a budget

At each call the model sees one long text and nothing else. In it are your instructions, the descriptions of the tools, the documents you looked up, the conversation so far, and the question. This text is the **context**, and its largest possible size is the **context window**.

Modern windows are huge, so why not simply put everything in? For the same reason that you do not give a colleague the whole filing cabinet when they ask for one phone number. Everything you add costs money and time. And everything you add competes for attention with what matters, as you saw in [the chapter on transformers](#/c/transformers).

So the goal is not to fill the window. It is to find **the smallest amount of text that makes the right answer likely.** Try it in the lab: add parts one after another, and watch what they cost.

```lab context
```

## What fails, and what to do

When a good model gives a bad answer, look at what it had in front of it. Five things go wrong again and again, and each has another cure:

| Failure | Looks like | Fix |
|---|---|---|
| Missing | Confident answer from general knowledge | Retrieve it, or let the model ask |
| Buried | The fact was there but ignored | Send less, put key text near the end |
| Stale | Uses an old tool result | Drop or replace old results |
| Conflicting | Two policies, picks one at random | Resolve before sending, include dates |
| Poisoned | An early mistake repeats for ten turns | Restart from a clean summary |

Go through them with one example. A customer asks how long they can return a kettle. The rule is not in the context, and the model answers 30 days, because that is common: **missing**. It is there, on page 40 of 60: **buried**. It is there from last year: **stale**. Two versions are there: **conflicting**. Or the model said "14 days" by mistake five messages ago, and has relied on it ever since: **poisoned**.

The user sees the same thing in all five cases, a wrong number. That is why you cannot find the cause by looking at the answer. You have to read the context:

```note idea Read your own prompts
Log the final text exactly as sent and read ten of them each week. You will find a duplicated document, an empty variable or a contradicting instruction almost every time.
```

## A budget that decides for you

Context grows by accident. One more document here, a longer history there, and nobody ever decided that it should be 80,000 tokens. The cure is to decide in advance, in code: every part has a size and a rank, and the important ones are packed first.

It is like packing a rucksack. The passport goes in first, the third jumper last, and if there is no room, you know what stays at home.

In the program below, `0` is the highest rank. Some parts may be shortened, others only fit whole. Before you run it, look at the list `parts` and guess what will be missing with a limit of 3,000.

```python run Pack the window by priority
def pack(parts, limit):
    """parts: (name, tokens, priority, can_shorten). Lower number = more important."""
    used, kept, dropped = 0, {}, []
    for name, tokens, _, can_shorten in sorted(parts, key=lambda p: p[2]):
        room = limit - used
        if tokens <= room:
            kept[name] = tokens; used += tokens
        elif can_shorten and room >= 200:
            kept[name + " (cut)"] = room; used += room
        else:
            dropped.append(name)
    return kept, dropped, used

parts = [("system rules", 900, 0, False), ("question", 120, 0, False), ("best passage", 600, 1, False),
         ("passage 2", 700, 2, False), ("last 4 turns", 1200, 2, True), ("old turns", 5200, 5, True),
         ("passage 7", 650, 6, False), ("user profile", 300, 3, False)]
for limit in (3000, 6000):
    kept, dropped, used = pack(parts, limit)
    print(f"limit {limit}: used {used}\n  kept    {kept}\n  dropped {dropped}")
```

With 3,000 tokens, the user profile, the old turns and passage 7 stay outside, and the last four turns are cut. With 6,000, only passage 7 stays outside, and the old turns are cut.

The most valuable output is the last line: `dropped`. Write it to your log. When an answer lacks a fact, the first question is always "was it dropped?", and most systems cannot say.

## Order for caching

You know from [the chapter on transformers](#/c/transformers) that a provider can store the beginning of a prompt after processing it, and reuse it at perhaps a tenth of the price. There is one condition: the beginning must be *exactly* the same, from the first character on. One changed character, and everything after it is processed again.

So the order decides what you pay. Put first what never changes, and last what is always new:

```flow Most stable first
Tools -> System prompt -> Reference documents -> Conversation -> New question
```

It sounds easy, and is broken all the time. Somebody writes "Today is Tuesday, 14:32" into the first line of the system prompt, because the model should know the date. From now on no request matches another. Find such a mistake and repair it:

```exercise Find what breaks the cache
`shared_prefix(a, b)` should return how many leading characters two prompts share. Then fix `build` so that two requests with different times and questions share at least 90% of the shorter prompt.
=== starter
RULES = "You answer from the handbook. " * 40

def shared_prefix(a, b):
    return 0

def build(now, question):
    return f"Time: {now}\n{RULES}\nQuestion: {question}"

a = build("09:00:01", "How much leave do I get?")
b = build("09:00:07", "Can I work from home?")
print(shared_prefix(a, b), "of", min(len(a), len(b)))
=== check
Counts the shared start :: shared_prefix("abcd", "abxd") == 2
Identical strings :: shared_prefix("abc", "abc") == 3
The prompt is now cacheable :: shared_prefix(a, b) / min(len(a), len(b)) > 0.9
The time is still included :: "09:00:01" in a
=== hint
Loop over `zip(a, b)` and stop at the first difference. In `build`, move the time to the end, beside the question.
=== solution
RULES = "You answer from the handbook. " * 40

def shared_prefix(a, b):
    n = 0
    for x, y in zip(a, b):
        if x != y:
            break
        n += 1
    return n

def build(now, question):
    return f"{RULES}\nTime: {now}\nQuestion: {question}"

a = build("09:00:01", "How much leave do I get?")
b = build("09:00:07", "Can I work from home?")
print(shared_prefix(a, b), "of", min(len(a), len(b)))
```

These are the usual culprits: a time or a user name in the system prompt, JSON whose keys come in a different order each time, a list of tools that changes with each request, and earlier messages that were edited afterwards. You notice it in the usage data, which reports the number of cached tokens. If it stays at zero, look for one of these.

## Long conversations and agents

A conversation grows with every turn, and an agent that uses tools grows even faster. At some point you must make room. There are four ways, from the simplest to the most work:

- **Trim** old tool results. A search result from twenty steps ago is usually the largest part, and the least useful.
- **Compact:** replace old turns by a summary.
- **Write notes** to a file, and read them again when they are needed.
- **Isolate:** give a side task its own, empty context, and take back only its conclusion.

Every one of them loses something. So test whether the facts you need survive: mention something in turn 3, and ask for it in turn 60.

There is also a conflict with the last section. Whoever changes old messages destroys the cache. So do not tidy up a little at every turn. Leave everything alone for a long time, and then tidy up thoroughly, once:

```note production Append-only caching vs eager compaction
Summarising conversation history every few turns sounds tidy, yet mutating earlier messages breaks prefix caching on every turn and often *increases* your input bill. In production, keep the prefix append-only so cached reads cost 90% less, swap bulky old tool outputs for short placeholders only when needed, and trigger a full structured compaction only once the session crosses a high-water mark (such as 50% of the context budget), or isolate sub-tasks in a fresh sub-call so they never bloat the main thread.
```

```note contexttrace Trimming, compacting, and offloading bulky outputs
Three Almanac projects show how context budgets work in real code. In **Chat client**, `trimming.py` (`trim`) leaves the system prompt untouched and summarises the oldest turns only when message size exceeds `limit`, keeping the latest exchange intact. In **Coding agent**, `compacting.py` (`compact`) preserves the last `keep` tool results and replaces older outputs over `long` characters with compact stubs. **Agent harness** goes further in `offload.py` (`shorten`, `read_part`, `find`): oversized tool dumps are saved to hashed files so the agent reads only slices it needs.
```

## What a summary must keep

"Summarise the conversation so far" is a dangerous instruction. The model writes something pleasant and general, and exactly the details that matter are gone. Tell it what must survive:

1. **The goal**, in the user's own words.
2. **What was decided**, and why. Include what was *rejected*, or it will be suggested again.
3. **Facts**: names, numbers, file names, copied exactly.
4. **Where things stand**: what is done, half done, and next.
5. **Rules the user gave**, such as "never write to the client directly".

Losing the fifth is the worst. The agent carries on, friendly and diligent, and no longer knows what it was not allowed to do. Some teams therefore keep such rules outside the conversation, and add them to every call.

You can test a summary like any other result. The program below looks for four facts in two summaries. The first is what you get without instructions, the second follows the list:

```python run Did the important facts survive?
facts = {"order": "A-7714", "limit": "never above 200", "rejected": "voucher", "name": "Ngozi"}
summaries = {
    "generic": "The customer Ngozi has a problem with an order and wants a solution. We discussed options.",
    "guided":  "Goal: refund for Ngozi, order A-7714. Rule: never above 200. Rejected: voucher. Next: get approval.",
}
for name, text in summaries.items():
    lost = [k for k, v in facts.items() if v.lower() not in text.lower()]
    print(f"{name:8s} lost: {lost or 'nothing'}")
```

The general summary reads better, and it has lost the order number, the limit and the rejected voucher. Write such a test for your own agent, and run it whenever you change the instruction for the summary.

## Tool results are context too

Think of a tool that looks up a customer. It returns 30 fields, because the database has 30. The model needs four. The other 26 cost tokens now, *and in every later turn*, because the result stays in the conversation.

So shape the result for the reader before it goes into the context: only useful fields, with names one can understand, and at most 20 rows, followed by "134 more, please narrow the search". In an agent this is often the largest saving of all, and the answers get better as well, because less noise surrounds the facts.

```note pitfall Unbounded tool outputs cause quadratic bills and 400 crashes
If a search or CRM tool returns an unfiltered 25,000-token JSON payload on step 2 of a 10-step run, every remaining turn resends that blob. One unpaginated query balloons into 200,000+ input tokens on a single ticket, drags p95 latency past 30 seconds, and eventually hits a hard `400` context-length crash halfway through the job. Enforce field projection, row caps, and a hard character ceiling inside every tool wrapper before the response ever enters message history.
```

## Just in time beats just in case

There are two ways to give a model access to 40 documents. You can put all of them in, just in case. Or you give it a list with 40 titles and one line about each, and a tool that opens one. Then it reads what it needs, just in time.

The second way suits agents, program code and thick manuals. It has a price: each opening is another round trip. For a simple feature that answers questions, one good search in advance is still faster.

The same idea works for instructions. The guide for refunds has two pages and is needed in one conversation out of ten. So keep a short core in the system prompt, and load the guide when the subject is refunds. Such instructions that are loaded when needed are called **skills**, and you will meet them in [the chapter on harnesses](#/c/harness).

## Resolve conflicts before the model sees them

What does a model do when one document says 14 days and another 30? It takes one of them, or it writes "14 to 30 days". It cannot know which is right, and it will rarely ask.

You can know it, because you have the dates. So solve this in code, before the model reads anything:

- If there are several versions, take the newest that is valid.
- Throw out what has expired.
- Label every source with its date and status.
- Say what to do if a contradiction remains: "Say that the sources disagree, and give both dates."

## Measure it like anything else

How many documents should you put in: three, or twenty? You do not have to guess. Run your test cases with 3, 5, 10 and 20, and write down quality and cost.

You will nearly always see the same picture. Quality rises at first, then stays level, and finally falls, because the useful passages drown among the others. The cost rises in a straight line all the time. So choose the point just before the curve becomes flat.

Repeat this when you change the model. Newer ones often cope with more.

## What to remember

- Look for the smallest text that makes the right answer likely. More is not better.
- When an answer is wrong, read the context first: missing, buried, stale, conflicting or poisoned?
- Pack by rank, and log what was dropped.
- Stable parts first, changing parts last. Otherwise the cache does nothing.
- Shorten tool results before they enter the conversation, and tell a summary what it must keep.

All of this was about text. [The next chapter](#/c/multimodal) adds pictures, documents and sound. To build a budget and a summary yourself, take [the chat client](#/b/chat-client) and [the agent harness](#/b/agent-harness).

```quiz
Q: The cache never hits, although the system prompt "never changes". What do you look for?
+ Something variable near the top, such as a date
- A cache that is too small
- A slow model
> Caches match from the first character. A single changing value early on invalidates everything after it.

Q: An agent gets worse after 40 steps. What is the likeliest cause?
- The model is tired
+ Old tool output crowds the context
- The API is throttling quality
> Long histories full of stale results distract the model. Clear old results or compact the conversation.

Q: After compaction, an agent emails a client although the user forbade it 50 turns earlier. What is the most reliable fix?
- A longer summary
+ Keep user rules outside the history and add them on every call
- A larger context window
> Summaries lose things. Permanent rules deserve a permanent place, and for real safety a permission check in the tool.

Q: A tool returns 6,000 tokens of JSON, of which the task needs 150. Which cost do people overlook?
- The database query
+ It is sent again on every following turn
- Parsing time
> History is resent each time. Trim results at the source.
```
