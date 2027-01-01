---
title: Observability
part: Production
minutes: 12
summary: When someone says "it gave a weird answer yesterday", be able to find it and explain it.
book: 10:465-472
terms: monitoring observability traces logs metrics drift
---
"Your assistant said something strange to a customer yesterday." You open the server log. It says: `200 OK, 6.8 seconds`. Everything was fine, as far as the server knows. What was the question? Which documents did it find? What did the model really read? If you did not record it, nobody will ever know. This chapter is about being able to answer.

After this chapter you can:

- record a request so that each step can be looked at later
- get from a complaint to its cause in a few minutes
- choose the few numbers and alarms that deserve attention
- keep all this without collecting your users' secrets

You need [the path of a RAG request](#/c/rag): rewrite, search, rank, generate.

## Trace the whole request

An ordinary record says, "Request answered, 6.8 seconds." But so much happened in that time: a question was rewritten, something was searched for, a tool was called, a model wrote. What took so long? To see that, you record a **trace** for each request. Each step in it is called a **span**:

```text One slow answer, explained
answer_question                     6.8 s   $0.021
├─ rewrite_query      small model   0.6 s   180 in, 22 out
├─ retrieve           postgres      0.1 s   40 candidates
├─ rerank             reranker      0.4 s   40 → 5
├─ generate           large model   5.5 s   6,210 in (4,900 cached), 390 out
└─ check_citations    code          0.0 s   pass
```

Somebody says, "The app is so slow." Now you can see why. 80% of the time is for the writing, and the search is already quick. Without this picture, people often spend a week speeding up a search that takes 0.1 seconds, while the model takes 5.5.

## What to record on a model span

A tree like this is only as useful as what is written on its branches.

So that it helps you later, write down enough for each call to the model:

- **what was used**: the exact model, the version of the prompt and the settings
- **what happened**: the question, the answer, the tools, why it stopped, and how often it tried again
- **what it cost**: tokens, money and time
- **who it was for**: the user, the customer and the feature

And give it a number, so that you can add a thumbs-up or a mark later.

Where possible, emit those fields using OpenTelemetry's shared GenAI semantic conventions. Sticking to standard attribute names means you can swap tracing backends later without rewriting instrumentation across your whole codebase. Here is the basic structure of a span tree in twenty lines of Python. The part with `with span(...)` at the bottom is what your own code would look like. Each `with` opens a branch and closes it when the block ends:

```python run A tiny tracer
import time, contextlib
spans, depth = [], 0

@contextlib.contextmanager
def span(name, **attrs):
    global depth
    s = {"name": name, "depth": depth, **attrs}
    spans.append(s); depth += 1; start = time.perf_counter()
    try:
        yield s
    except Exception as e:
        s["error"] = repr(e); raise
    finally:
        depth -= 1; s["ms"] = round((time.perf_counter() - start) * 1000)

with span("answer_question", user="u7"):
    with span("retrieve", k=5):
        time.sleep(0.02)
    with span("generate", model="large", prompt="answer@4") as s:
        time.sleep(0.06); s["tokens_out"] = 120
for s in spans:
    print("  " * s["depth"], {k: v for k, v in s.items() if k != "depth"})
```

The output is a small tree: `answer_question` on the outside, and `retrieve` and `generate` inside it. The times of the two inner spans add up to about that of the outer one. So you see at once where the time went.

## From complaint to cause in five minutes

With this you can do what was impossible at the beginning of the chapter.

Somebody writes, `"Yesterday, the assistant told a customer the wrong notice period."` You should be able to find out why in five minutes. Practise these six steps until everybody can do them:

1. **Locate the exact run.** Search by customer ID and timestamp, or even better, print a short reference code under every answer (`"ref 7F3K"`). Adding that tiny code takes an hour to build and saves hundreds of hours of support back-and-forth.
2. **Inspect the final answer and its citations.** You see it cited `"HR handbook, section 4"`.
3. **Look at the search.** Section 4 was from an old handbook from 2024. The new one from 2026 was only in eighth place.
4. **Open the `generate` span.** Only the top five chunks were passed to the model, so the correct 2026 text was never even in the prompt.
5. **Measure the blast radius.** Run one ad-hoc query across the last 30 days: how many runs cited a document that already had a newer version? Answer: 212.
6. **Repair it.** Leave out old versions when searching. Add this question to your tests. And write to the customers who got a wrong answer, if it matters.

Step 5 is what makes the difference. You can answer a question about the past that you hadn't even thought of when you wrote the program.

## Questions your traces must answer

In step 5 you asked a question about thousands of runs at once. This is worth a closer look.

Overall averages are dangerously good at hiding localised disasters. A broken tenant filter or a bad prompt rollout affecting one big customer can look like a harmless 3% wiggle in your global dashboard. Run a quick query across synthetic trace rows to see how fast grouping exposes the culprit. The program invents 3,000 runs and hides one fault in them. Try to name the customer and the version from the output:

```python run Ask your traces
import sqlite3, random
random.seed(2)
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE runs(id INTEGER, feature TEXT, release TEXT, tenant TEXT, ms INTEGER, cost REAL, chunks INTEGER, stop TEXT)")
for i in range(3000):
    rel = "r14" if i > 1500 else "r13"; ten = random.choice(["acme", "globex", "initech"])
    slow = rel == "r14" and ten == "globex"
    db.execute("INSERT INTO runs VALUES (?,?,?,?,?,?,?,?)", (i, random.choice(["ask", "ask", "summary"]), rel, ten,
        int(random.lognormvariate(8.2 if slow else 7.5, .4)), random.uniform(.01, .03), 0 if slow and random.random() < .3 else 5,
        "max_tokens" if random.random() < .02 else "end_turn"))
def ask(title, sql):
    print(title); [print("  ", *r) for r in db.execute(sql)]
ask("empty searches by release and tenant", "SELECT release, tenant, ROUND(AVG(chunks = 0) * 100, 1) || '%' FROM runs GROUP BY 1, 2 HAVING AVG(chunks = 0) > 0")
ask("average time", "SELECT release, tenant, CAST(AVG(ms) AS INT) || ' ms' FROM runs GROUP BY 1, 2 ORDER BY AVG(ms) DESC LIMIT 2")
ask("answers cut off", "SELECT feature, SUM(stop = 'max_tokens') FROM runs GROUP BY 1")
```

Now you can see it at once. One customer (`globex`) with one version (`r14`) finds nothing in 30% of cases. In the average of everybody, you would hardly have noticed. So write down with each step which version, customer, feature, model and language it was. Then you can sort by that later.

## Three dashboards

You cannot ask every question every day. The most important ones belong on a screen.

Conventional web services get away with watching latency, error rates, and CPU. AI products need three distinct views side by side:

1. **Health**: errors broken down by type, latency at the 50th, 95th, and 99th percentiles (split into TTFT and total time), and rate-limit headroom.
2. **Money**: spend broken down by feature, tenant, and model, and, most revealingly, cost per *successful* user task rather than just cost per API call.
3. **Quality**: sampled judge pass rates, refusal rate, empty-retrieval rate, user edits or thumbs-down feedback, and tool error rates.

The third one is often forgotten. With AI, everything can look fine, and the answers can still be wrong. If the search is broken, the server still answers in half a second, politely and sure of itself. Only it is wrong.

## Alerts worth waking up for

Nobody looks at a screen at night. For that there are alarms.

Only wake somebody at night if something has clearly broken: many errors, suddenly slow, or suddenly expensive. Or if something else jumps: the answers are suddenly much shorter, it refuses much more often, or it finds nothing. That way, you notice silent failures in minutes, and not after days.

If something gets worse slowly, nobody has to get out of bed. Look at that once a week, when you have time to read and think.

## Quality as a time series

Slow changes need another view: the same number, day after day.

Let your AI judge mark about 200 random answers every day, and draw a line of the results. It will go up and down a little. Three or four points are just chance, so don't panic about one bad day. But if it is low for three days in a row, or drops right after a change, look into it at once.

Next to that, draw a few simple things that cost nothing. How long are the answers? How often does it refuse? How often does the search find nothing? How often do people ask the same thing again? You can count that for **every** answer. And it often shows a problem hours before the judge does.

## Drift

When that line falls although you have changed nothing, the reason lies outside your code.

Even if you don't change anything for three months, something changes. People ask in new ways. Your documents get old. And the provider may change the model. So run your fixed test questions every night. And compare what people ask this week with what they asked last month.

```note pitfall There are private things in your records
People write anything into a chat: names, contracts, even passwords. If you record everything, all of that is in there too. So cover up private things before you save them. Decide who may look at them, and delete them after some time. And if somebody wants their data deleted, don't forget the records.
```

## Detecting drift in questions

The first of those reasons, new questions, can be measured.

Sometimes it isn't your program that has changed, but the questions. To see that, turn each day's questions into embeddings, and compare them with last month's topics. Look at two numbers. How far are the questions from the nearest **known** topic? And how many don't fit any of them?

If there are more and more that don't fit, read 30 of them. Nearly always, there is a reason. There is a new product that your documents don't mention. Or there are new customers. Or somebody is trying to trick your system.

```note contexttrace Where you will build this
In **LLM gateway**, each request writes one line (`logs.py`), and you can see how long the slowest ones take (`metrics.py`). In **Invoice extractor**, you look at each field separately (`fieldscore.py`).

In **Monitoring**, you notice slow answers (`tail.py`) and new topics (`drift.py`). And if something has got worse, you find out quickly which change was to blame (`bisect_change.py`).
```

## Sampling

All this produces a great deal of data. Must you keep everything?

If you save every text in full, that gets expensive. Numbers hardly take up any room. So keep **all** the numbers, and only **some** of the texts. Always keep the text if there was an error or a thumbs-down. Keep it too if it was very slow or expensive, or came from a new version. And keep 5% of all the others, picked at random.

Don't leave out these 5%. If you only keep the bad ones, you don't know what normal looks like. Then something looks strange to you, and it is like that in the good ones too.

Decide at the **end** if you keep something. Only then do you know if it was slow or went wrong. This is called **tail sampling**.

```note production You don't have to keep everything
If you save every question and every answer in full, that soon costs nearly as much as the model. And you collect a lot of private things.

It is better to keep **all** the numbers, **all** the errors and everything that was unusually slow. Of the rest, a small sample is enough, for example 5 out of 100.
```

## What not to log

There is one more reason to keep less: what is not stored cannot be stolen.

Some things must never be in there: keys, passwords, card numbers, or anything about somebody's health. Remove them **in your own program**, before anything is sent on. Don't rely on somebody else to do it later.

Delete the texts after a short time, for example after 30 days. You can keep the numbers for a year. Write down who in the company has read conversations. And now and then, test if deleting works: delete a made-up user, and then look for them.

## What to remember

- Record each request as a tree of steps, with the model, the version of the prompt, tokens, cost and time.
- Give every answer a short code, so that a complaint leads to the right record.
- Always look at groups: version, customer, feature. The average hides the damage.
- Watch the quality too. When a search finds nothing, the server still reports success.
- Keep all numbers and only some texts. Mask personal data before it leaves your program.

You can now see what your system does. [The next chapter](#/c/security) is about people who want it to do something else. To build this, take [the monitoring project](#/b/monitoring).

```quiz
Q: All services are green but users say answers got worse. What was not being watched?
- CPU
+ Quality signals such as judge scores and empty retrievals
- Uptime
> AI failures are often successful requests with bad content.

Q: Why store the prompt version on every call?
+ To connect a change in quality to a change in the prompt
- To save tokens
- For billing
> Without it, you cannot tell which outputs came from which version.

Q: You store only traces with errors and complaints. What do you lose?
+ Knowledge of what normal looks like
- Storage space
- The ability to fix errors
> Without a random sample you cannot say whether something in a bad trace is unusual.

Q: Overall latency rose 6% after a release. What is the most useful next query?
- The average again tomorrow
+ The same number split by tenant, feature and input size
- CPU use
> Small shifts in an average are often a large problem for one group.
```
