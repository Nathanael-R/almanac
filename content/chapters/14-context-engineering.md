---
title: Context engineering
part: Working with models
minutes: 20
summary: Decide what the model sees on every call: what goes in, in which order, and what gets thrown away.
book: 5:218-224; 6:300-305
terms: context length context efficiency memory prompt caching
---
## The window is a budget

On every call the model sees one long text: instructions, tool descriptions, retrieved documents, history, and the question. All of it costs money and time, and all of it competes for attention. More is not better. The goal is the smallest set of text that makes the right answer likely.

```lab context
```

## What fails, and what to do

| Failure | Looks like | Fix |
|---|---|---|
| Missing | Confident answer from general knowledge | Retrieve it, or let the model ask |
| Buried | The fact was there but ignored | Send less, put key text near the end |
| Stale | Uses an old tool result | Drop or replace old results |
| Conflicting | Two policies, picks one at random | Resolve before sending, include dates |
| Poisoned | An early mistake repeats for ten turns | Restart from a clean summary |

## Order for caching

Providers can store the processed start of a prompt and reuse it, often at around a tenth of the input price. The match is exact from the very first character. One changed character near the top means everything after it is processed again.

```flow Most stable first
Tools -> System prompt -> Reference documents -> Conversation -> New question
```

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

The usual cache breakers are timestamps or user names in the system prompt, JSON with unsorted keys, a tool list that varies per request, and editing old messages. Watch the cached-token count in the usage data. If it stays at zero, one of these is the cause.

## Long conversations and agents

- **Trim** old tool output first. It is usually the largest and least useful part.
- **Compact**: replace old turns with a summary that keeps decisions, open tasks, names and numbers.
- **Write notes** to a file or table, and read them back when needed.
- **Isolate**: give a sub-task its own clean context, and return only the conclusion.

Each of these loses something. Test that the facts you care about survive, for example by asking about turn 3 at turn 60.

```note production Append-only caching vs eager compaction
Summarising conversation history every few turns sounds tidy, yet mutating earlier messages breaks prefix caching on every turn and often *increases* your input bill. In production, keep the prefix append-only so cached reads cost 90% less, swap bulky old tool outputs for short placeholders only when needed, and trigger a full structured compaction only once the session crosses a high-water mark (such as 50% of the context budget) — or isolate sub-tasks in a fresh sub-call so they never bloat the main thread.
```

```note idea Read your own prompts
Log the final text exactly as sent and read ten of them each week. You will find a duplicated document, an empty variable or a contradicting instruction almost every time.
```

```note contexttrace Trimming, compacting, and offloading bulky outputs
Three Fieldbook projects show how context budgets work in real code. In **Chat client**, `trimming.py` (`trim`) leaves the system prompt untouched and summarises the oldest turns only when message size exceeds `limit`, keeping the latest exchange intact. In **Coding agent**, `compacting.py` (`compact`) preserves the last `keep` tool results and replaces older outputs over `long` characters with compact stubs. **Agent harness** goes further in `offload.py` (`shorten`, `read_part`, `find`): oversized tool dumps are saved to hashed files so the agent reads only slices it needs.
```

## A budget that decides for you

Context grows by accident unless code enforces a plan. Give each part a limit and a priority, then fill in order of importance.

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

Log `dropped`. When an answer lacks a fact, the first question is "was it dropped?", and most systems cannot say.

## What a summary must keep

Compaction is lossy, so tell the model what must survive. A prompt that works for long tasks asks for these headings:

1. **Goal**, in the user's own words.
2. **Decisions made**, and why. Including things that were *rejected*, or they will come back.
3. **Facts**: names, numbers, ids, file paths, copied exactly.
4. **State**: what is done, what is half-done, what comes next.
5. **Rules the user gave** ("never email the client directly").

Losing number 5 is the dangerous one: the agent carries on politely, without the limit it was given. Some teams keep user rules outside the conversation and add them again on every call.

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

Make a version of this test for your own agent, and run it every time the summary prompt changes.

## Just in time beats just in case

Instead of loading 40 documents, give the model a list of names with one-line descriptions, and a tool to open them. It reads what it needs. This suits agents, code bases and long manuals. The price is more turns, so for a simple question-and-answer feature one good retrieval is still faster.

The same idea applies to instructions. Keep a short core in the system prompt, and load the detailed guide for refunds only when the subject is refunds. Agent "skills" are exactly this.

## Tool results are context too

An API that returns 30 fields per customer, when the task needs four, costs tokens on that turn *and on every later one*. Shape results for the reader: only useful fields, readable names, at most 20 rows with "134 more, narrow your search". This is often the largest saving in an agent, and it raises quality as well.

```note pitfall Unbounded tool outputs cause quadratic bills and 400 crashes
If a search or CRM tool returns an unfiltered 25,000-token JSON payload on step 2 of a 10-step run, every remaining turn resends that blob. One unpaginated query balloons into 200,000+ input tokens on a single ticket, drags p95 latency past 30 seconds, and eventually hits a hard `400` context-length crash halfway through the job. Enforce field projection, row caps, and a hard character ceiling inside every tool wrapper before the response ever enters message history.
```

## Resolve conflicts before the model sees them

If two documents disagree, the model may choose either or blend them. In code: prefer the newest valid version, drop expired ones, label every source with date and status, and tell the model what to do when conflicts remain ("say that the sources disagree, and give both dates").

## Measure it like anything else

Run your evaluation set with 3, 5, 10 and 20 passages. Quality usually rises, flattens and then falls, while cost rises in a straight line. Choose the point just before the curve goes flat. Repeat the test when you change models, since newer ones often cope with more.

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
