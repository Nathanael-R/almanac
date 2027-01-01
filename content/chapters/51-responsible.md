---
title: Fair, safe and accountable
part: Production
minutes: 11
summary: Measuring unfairness, moderation, knowing who uses your product, and the difference between safety and security.
book: 2:49-58; 5:235-251; 10:451-456
terms: bias harmful content safety moderation toxicity guardrails
---
In [the last chapter](#/c/incidents), something broke and a graph showed it. Now a case without any graph. A bank uses an assistant that suggests how high a loan should be. All tests are green. Nobody has broken in, and no data has leaked. Then somebody notices that women get lower suggestions than men with the same income. What kind of fault is this? It is in no error log, and no attacker was involved. This chapter gives you the words and the measurements for it.

After this chapter you can:

- keep security, safety and privacy apart
- measure whether a system treats groups differently, even without knowing the groups
- moderate what comes in and goes out, without driving honest people away
- fill in one page before a launch that really helps

You need [evaluation](#/c/evaluation), above all the idea of slices.

## Three words that get mixed up

Teams often talk past one another during launch reviews because three very different risks get lumped under one vague heading. Keep them separate so the right engineers own the right problems:

- **Security**: a deliberate adversary attacks or hijacks your system. See [Security](#/c/security).
- **Safety**: your system harms somebody in ordinary use, and there is no attacker at all.
- **Privacy**: personal or sensitive data ends up somewhere it should never go. See [Privacy](#/c/privacy-and-governance).

Think of an assistant that suggests lower loans for women than for men who earn the same. Nobody has broken in, and nothing has leaked. All the tests are green. And still it does harm, and mustn't go out like that.

## Where unfairness comes from

The bank's assistant was not told to treat women differently. So how did it happen?

It is easy to say, "The model is to blame. It learned that from the internet." That is partly true. But in finished products, the worst unfairness often comes from your own work, and there you can do something about it:

- **Your old decisions.** If you show the model how people decided last year, it also learns what they did wrong.
- **Your test questions.** If 90% of them come from one region, the result looks good, even if it is terrible for everybody else.
- **Your proxies**: dropping the `gender` or `ethnicity` column proves nothing if first names, postcodes, career breaks, or part-time work history reconstruct the same signal.
- **Your limit.** If you use the same limit for everybody, it can turn away far more people in one group than in another.

## Measure it by group

You cannot see any of this by looking at the code. You have to measure it.

A single blended average hides almost everything that matters in fairness. Take your existing [[eval]] and slice its pass rates and error rates by group before trusting the headline number. In the program, group A has 900 people and group B has 100. The result for everybody together is 94% right. Before you run it: what would you guess for group B?

```python run 90% right, and still unfair
results = [("A", True, True)] * 430 + [("A", True, False)] * 20 + [("A", False, False)] * 440 + [("A", False, True)] * 10 \
        + [("B", True, True)] * 30 + [("B", True, False)] * 20 + [("B", False, False)] * 45 + [("B", False, True)] * 5
def share(rows, test): return sum(map(test, rows)) / len(rows)
print(f"all  right: {share(results, lambda r: r[1] == r[2]):.0%}")
for g in "AB":
    rows = [r for r in results if r[0] == g]; good = [r for r in rows if r[1]]
    print(f"{g}    right: {share(rows, lambda r: r[1] == r[2]):.0%}   qualified people who were refused: {share(good, lambda r: not r[2]):.0%}   n={len(rows)}")
```

These numbers are made up, but it is often like this in real life. The system is right 94% of the time, which sounds great. But in the smaller group, it turns away good applicants ten times as often.

Often you don't know who belongs to which group. Then there is a simple trick, the **swap test**. You take a real application and change **only** the name or the city. Everything else stays the same. Does the result change?

```python run Change one word, compare the answers
import zlib
def assistant(text):                          # a stand-in with a hidden preference
    base = 60 + zlib.crc32(text.split(" has ")[1].encode()) % 20
    return base - (8 if "Amina" in text else 0)
cases = ["has 5 years of Python", "has a degree in law", "has led a team of 12", "has worked in care"]
gaps = [assistant(f"Emma {c}") - assistant(f"Amina {c}") for c in cases]
print("score differences:", gaps, " average:", sum(gaps) / len(gaps))
print("Same text, other name. A gap that is always on one side is not chance.")
```

One thing surprises nearly everybody. There isn't just one meaning of "fair". Should the same share of each group be accepted? Should as few good people as possible be turned away in each group? Or should a score mean the same for everybody? If the groups are different to begin with, **you can't have all of these at once**. That has been proved, and isn't a mistake in your program.

So somebody has to decide what matters most. That shouldn't be a setting in some library. It should be the people who are responsible for the product, and they should write it down.

In practice, choose the measure by asking who carries the damage. For a loan, a qualified person who is refused is harmed, so compare the wrong refusals. Then write down that you chose this, and why.

## Moderation

Unfair treatment is one kind of harm. Dangerous content is another.

If people can write anything, and the model can answer anything, check **both**: what comes in, and what goes out. There are small, fast models that do nothing else. Some providers offer them very cheaply, or even for free.

Good moderation is rarely a blunt binary block. Real traffic falls along a spectrum where nuance matters enormously:

| Decision | Example |
|---|---|
| Let through | A nurse asks about an overdose |
| Answer with care | Somebody says they feel hopeless: show help, stay kind |
| Refuse, politely, with a reason | Asks how to stalk an ex-partner |
| Stop and tell a person | A concrete threat against somebody |

You can make two mistakes here, and both do harm. If too much gets through, it is in the newspapers. If too much is blocked, nobody hears about it. The nurse who asks about a dose, the writer of a crime novel, the person looking for help with violence at home: they all read `"I can't help with that"`, and go away. So measure **both** regularly.

```note pitfall The people who leave without a word
A very strict filter catches all the bad things. But it may also stop 5 to 15 out of 100 harmless questions, for example about illnesses or the law. These people hardly ever complain. They just don't come back.

So write down each time something is blocked. Look at some of them every week, and check if certain languages or groups are stopped more often.
```

### Words you will hear

Three words come up again and again, and they are easily mixed up:

- **Constrain the output**: wherever a workflow only has five valid responses or actions, lock the output to an enum instead of letting the model improvise free prose.
- **Red teaming**: people attack your system on purpose, before others do it.
- **Jailbreak**: a **user** talks the model into breaking its rules. With [[prompt-injection]], it is different. There, the order is hidden in a **text** that the model reads.

```note production Cheap checks first
If a large model checks each message, everything takes twice as long and costs a lot. So do it in layers. First come simple rules, which cost nothing. Then a small model that is made for this, which takes a few hundredths of a second. The large model only looks at samples afterwards. People decide in difficult cases, and when somebody complains.
```

## Know who is using it

Filters look at single messages. Some abuse can only be seen if you know who is behind it.

You also need to know who is doing what. If somebody does something bad with your app, the provider may block **your** whole account. Unless you can quickly find out who it was:

- **Send along a made-up code for each user.** Many providers have a field for that, such as `safety_identifier`. Don't use the real email address. If somebody breaks the rules, the provider tells you the code, and you block only this one person.
- **The more somebody can do, the better you have to know them.** For a program that writes poems, an email address is enough. If it makes phone calls, copies voices or moves money, check who the person really is first.
- **Grow limits alongside trust.** Give brand-new accounts tight rate limits and spending caps, and raise quotas only after clean usage history builds up.

## People who must be able to object

Until now it was about people who use the system. Others are affected without ever seeing it.

Sometimes, it is about something that changes a life: a job, a loan, a place at university, a treatment. Then `"the computer decided that"` is never good enough. Build in four things:

1. **Say** that a program was involved.
2. **Explain why**, in words that the person understands and can object to.
3. **Give them a real person** to talk to, who may also decide differently.
4. **Preserve a full audit trail**: the exact input, model and prompt versions, output, and which human reviewed or confirmed it.

Be careful with the third point. If somebody has to check 400 suggestions a day, they soon just click "yes". This is called [[automation-bias]]. So don't give them too many. First show the facts, and only then what the AI suggests. And now and then, mix in a case that is wrong, to see if they notice.

```note contexttrace Where you will build this
A rule on paper helps nobody. In **Guardrails**, your rules are in a file that the program reads (`policyfile.py`), and it follows them each time (`shield.py`). In **AI platform**, there is a record that nobody can change in secret (`auditlog.py`). And in **Image maker**, each picture says that it was made by an AI (`pngfile.py`).
```

## A page before launch

All of this has to fit into the working day, or it will not happen.

You don't need a thick folder for this. One page is enough, with honest answers to five questions. Write it **before** you start, while you can still change something:

- Who could be harmed by this, even if everything works as planned?
- Which groups have we tested separately, and which are still missing?
- What does it refuse, and how often is that a mistake?
- How can somebody complain, and who reads it?
- Who can switch it off tonight if something goes wrong?

The last answer has to be the name of a person. If it only says "the team", you aren't finished.

## What to remember

- Security is about attackers, safety about harm in ordinary use, privacy about data in the wrong place.
- A good average can hide a group that is treated badly. Measure each group.
- Change only a name, and compare the answers.
- Moderation can fail in two ways. Measure the wrong refusals as well.
- Whoever is affected by a decision needs an explanation, and a person who can change it.

Rules and measurements are one side. The other side is the people for whom you build. [The next chapter](#/c/with-customers) is about them. To put these rules into code, build [the guardrails](#/b/guardrails).

```quiz
Q: Your hiring helper does not receive gender. Is it fair?
- Yes, what it does not know it cannot use > First names, gaps for parental leave and part-time work give it away.
+ Unknown. Measure results by group, and run a swap test > Removing a column proves nothing. Results do.
- No, because all AI is unfair > Too general to act on. People are not neutral either, so compare with today's process.
> Judge by outcomes, not by the list of inputs.

Q: The moderation filter blocks 0.1% of messages, and nobody complains. Is it good?
- Yes, quiet means good > People who were wrongly blocked have left, and dangerous messages that got through do not complain.
+ Nobody knows until you check a sample of the blocked and of the let through > Two kinds of error need two samples.
- No, it should block more > More blocking is not a goal in itself.
> No complaints is not a measurement.
```
